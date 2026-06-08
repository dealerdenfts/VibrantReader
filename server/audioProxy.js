// ─────────────────────────────────────────────────────────────
// server/audioProxy.js
// Local Express server that resolves YouTube video IDs to 
// audio stream URLs using yt-dlp. Runs alongside Vite.
// ─────────────────────────────────────────────────────────────
import express from 'express';
import yts from 'yt-search';
import cors from 'cors';
import fetch from 'node-fetch';
import youtubedl from 'youtube-dl-exec';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3456;
const DEBUG = process.env.DEBUG_AUDIO === '1' || process.env.NODE_ENV !== 'production';

const STREAM_INFO_TTL_MS = 2 * 60 * 60 * 1000; // 2h for /streams metadata
const PLAY_URL_TTL_MS = 45 * 60 * 1000; // 45min for upstream play URLs

// videoId → { data, expiresAt }
const streamsCache = new Map();
// `${videoId}:${formatIndex}` → { info, format, expiresAt }
const playCache = new Map();

function log(...args) {
    if (DEBUG) console.log(...args);
}

const corsOptions = {
    origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
            return callback(null, true);
        }
        callback(new Error('CORS not allowed'));
    },
};

app.use(cors(corsOptions));

app.use((req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
});

async function getStreamInfo(videoId, forceRefresh = false) {
    const playKey = `${videoId}:meta`;
    if (!forceRefresh) {
        const cached = playCache.get(playKey);
        if (cached && cached.expiresAt > Date.now()) {
            log(`[AudioProxy] Stream info cache hit: ${videoId}`);
            return cached.info;
        }
    }

    const rawData = await youtubedl(`https://www.youtube.com/watch?v=${videoId}`, {
        dumpJson: true,
        noCheckCertificates: true,
        noWarnings: true,
        preferFreeFormats: true,
    });

    if (!rawData || !rawData.formats) {
        throw new Error('Could not extract formats');
    }

    const audioFormats = rawData.formats
        .filter(f => f.vcodec === 'none' && f.acodec !== 'none')
        .sort((a, b) => (b.abr || 0) - (a.abr || 0));

    if (audioFormats.length === 0) {
        throw new Error('No audio streams found');
    }

    const info = {
        title: rawData.title,
        author: rawData.uploader || '',
        lengthSeconds: rawData.duration || 0,
        formats: audioFormats,
    };

    playCache.set(playKey, {
        info,
        expiresAt: Date.now() + PLAY_URL_TTL_MS,
    });

    return info;
}

const apiRouter = express.Router();
app.use('/api/audio', apiRouter);

apiRouter.get('/streams/:videoId', async (req, res) => {
    const { videoId } = req.params;

    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        return res.status(400).json({ error: 'Invalid video ID' });
    }

    const cached = streamsCache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
        log(`[AudioProxy] Cache hit: ${videoId}`);
        return res.json(cached.data);
    }

    try {
        log(`[AudioProxy] Resolving: ${videoId} using yt-dlp`);
        const info = await getStreamInfo(videoId);

        const data = {
            title: info.title,
            author: info.author,
            lengthSeconds: info.lengthSeconds,
            audioStreams: info.formats.map((f, i) => ({
                url: `http://localhost:${PORT}/api/audio/play/${videoId}?formatIndex=${i}`,
                mimeType: f.acodec === 'opus' ? 'audio/webm; codecs="opus"' : 'audio/mp4; codecs="mp4a.40.2"',
                bitrate: f.abr || 0,
                quality: 'AUDIO_QUALITY_MEDIUM',
                contentLength: f.filesize || '0',
            })),
        };

        streamsCache.set(videoId, {
            data,
            expiresAt: Date.now() + STREAM_INFO_TTL_MS,
        });

        log(`[AudioProxy] ✓ ${videoId}: ${data.audioStreams.length} audio streams`);
        res.json(data);
    } catch (err) {
        console.error(`[AudioProxy] Error for ${videoId}:`, err.message);
        res.status(500).json({ error: err.message });
    }
});

apiRouter.get('/play/:videoId', async (req, res) => {
    const { videoId } = req.params;
    const formatIndex = parseInt(req.query.formatIndex || '0', 10);

    try {
        log(`[AudioProxy] Piping stream for: ${videoId} (formatIndex: ${formatIndex})`);

        let info;
        try {
            info = await getStreamInfo(videoId);
        } catch {
            info = await getStreamInfo(videoId, true);
        }

        const format = info.formats[formatIndex] || info.formats[0];

        if (!format || !format.url) {
            return res.status(404).send('Stream not found');
        }

        const streamRes = await fetch(format.url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Range': req.headers.range || 'bytes=0-',
            },
        });

        if (streamRes.status === 403 || streamRes.status === 410) {
            playCache.delete(`${videoId}:meta`);
            const freshInfo = await getStreamInfo(videoId, true);
            const freshFormat = freshInfo.formats[formatIndex] || freshInfo.formats[0];
            if (!freshFormat?.url) {
                return res.status(404).send('Stream not found after refresh');
            }
            const retryRes = await fetch(freshFormat.url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                    'Range': req.headers.range || 'bytes=0-',
                },
            });
            if (!retryRes.ok) {
                return res.status(retryRes.status).send('Upstream error after refresh');
            }
            pipeStreamResponse(retryRes, res, freshFormat);
            return;
        }

        if (!streamRes.ok) {
            console.error(`[AudioProxy] Upstream ${streamRes.status} for ${videoId}`);
            return res.status(streamRes.status).send('Upstream error: ' + streamRes.statusText);
        }

        pipeStreamResponse(streamRes, res, format);
    } catch (err) {
        console.error(`[AudioProxy] Stream piping error for ${videoId}:`, err.message);
        if (!res.headersSent) {
            res.status(500).send('Error piping stream');
        }
    }
});

function pipeStreamResponse(streamRes, res, format) {
    streamRes.headers.forEach((value, key) => {
        if (['content-length', 'content-range', 'content-type', 'accept-ranges'].includes(key.toLowerCase())) {
            if (key.toLowerCase() === 'content-type') {
                value = format.acodec === 'opus' ? 'audio/webm' : 'audio/mp4';
            }
            res.setHeader(key, value);
        }
    });
    res.status(streamRes.status);
    streamRes.body.pipe(res);
}

apiRouter.get('/search/:query', async (req, res) => {
    const query = req.params.query;
    if (!query) {
        return res.status(400).json({ error: 'Query is required' });
    }

    try {
        log(`[AudioProxy] Searching for: ${query}`);
        const results = await yts({ query, pageStart: 1, pageEnd: 1 });

        if (!results || !results.videos || results.videos.length === 0) {
            return res.status(404).json({ error: 'No videos found' });
        }

        const mappedResults = results.videos.slice(0, 5).map(v => ({
            id: v.videoId,
            title: v.title,
            channel: { name: v.author?.name },
            duration: { lengthSec: v.seconds },
        }));

        res.json(mappedResults);
    } catch (err) {
        console.error(`[AudioProxy] Search error for "${query}":`, err.message);
        res.status(500).json({ error: err.message });
    }
});

app.use(express.static(path.join(__dirname, '../dist')));

app.use((req, res, next) => {
    if (req.method !== 'GET') {
        return next();
    }
    if (req.path.startsWith('/api/audio') || req.path.startsWith('/assets')) {
        return next();
    }
    res.sendFile(path.join(__dirname, '../dist/index.html'));
});

app.listen(PORT, () => {
    console.log(`\n🎵 Audio Proxy running at http://localhost:${PORT}\n`);
});
