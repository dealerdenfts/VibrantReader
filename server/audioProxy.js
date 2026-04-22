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

// Allow all CORS
app.use(cors());

// Required for SQLite OPFS (SharedArrayBuffer)
app.use((req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
});

// Cache: videoId → { url, expiresAt }
const cache = new Map();

// Helper to get fresh stream info via yt-dlp
async function getStreamInfo(videoId) {
    const rawData = await youtubedl(`https://www.youtube.com/watch?v=${videoId}`, {
        dumpJson: true,
        noCheckCertificates: true,
        noWarnings: true,
        preferFreeFormats: true,
    });
    
    if (!rawData || !rawData.formats) {
        throw new Error('Could not extract formats');
    }

    // Filter audio-only formats, sort by highest bitrate
    const audioFormats = rawData.formats
        .filter(f => f.vcodec === 'none' && f.acodec !== 'none')
        .sort((a, b) => (b.abr || 0) - (a.abr || 0));

    if (audioFormats.length === 0) {
        throw new Error('No audio streams found');
    }

    return {
        title: rawData.title,
        author: rawData.uploader || '',
        lengthSeconds: rawData.duration || 0,
        formats: audioFormats
    };
}

const apiRouter = express.Router();
app.use('/api/audio', apiRouter);

// 1. Resolve Stream info (returns JSON to frontend)
apiRouter.get('/streams/:videoId', async (req, res) => {
    const { videoId } = req.params;

    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        return res.status(400).json({ error: 'Invalid video ID' });
    }

    // Check cache
    const cached = cache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
        console.log(`[AudioProxy] Cache hit: ${videoId}`);
        return res.json(cached.data);
    }

    try {
        console.log(`[AudioProxy] Resolving: ${videoId} using yt-dlp`);
        
        const info = await getStreamInfo(videoId);

        const data = {
            title: info.title,
            author: info.author,
            lengthSeconds: info.lengthSeconds,
            audioStreams: info.formats.map((f, i) => ({
                // We map the URL to OUR proxy to avoid 403 Forbidden / CORS errors
                url: `http://localhost:${PORT}/api/audio/play/${videoId}?formatIndex=${i}`,
                mimeType: f.acodec === 'opus' ? 'audio/webm; codecs="opus"' : 'audio/mp4; codecs="mp4a.40.2"',
                bitrate: f.abr || 0,
                quality: 'AUDIO_QUALITY_MEDIUM',
                contentLength: f.filesize || '0',
            })),
        };

        // Cache for 2 hours
        cache.set(videoId, {
            data,
            expiresAt: Date.now() + 2 * 60 * 60 * 1000,
        });

        console.log(`[AudioProxy] ✓ ${videoId}: ${data.audioStreams.length} audio streams`);
        res.json(data);
    } catch (err) {
        console.error(`[AudioProxy] Error for ${videoId}:`, err.message);
        res.status(500).json({ error: err.message });
    }
});

// 2. Play Stream proxy (Pipes the actual audio data to the browser to bypass CORS/403)
apiRouter.get('/play/:videoId', async (req, res) => {
    const { videoId } = req.params;
    const formatIndex = parseInt(req.query.formatIndex || '0', 10);

    try {
        console.log(`[AudioProxy] Piping stream for: ${videoId} (formatIndex: ${formatIndex})`);
        
        // Always fetch fresh URLs for piping because YouTube URLs expire quickly
        const info = await getStreamInfo(videoId);
        const format = info.formats[formatIndex] || info.formats[0];
        
        if (!format || !format.url) {
            return res.status(404).send('Stream not found');
        }

        // Fetch the stream manually and pipe it, injecting User-Agent
        const streamRes = await fetch(format.url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Range': req.headers.range || 'bytes=0-'
            }
        });

        if (!streamRes.ok) {
            console.error(`[AudioProxy] Upstream ${streamRes.status} for ${videoId}`);
            return res.status(streamRes.status).send('Upstream error: ' + streamRes.statusText);
        }

        // Forward headers to the browser (for scrubbing/seeking support)
        streamRes.headers.forEach((value, key) => {
            if (['content-length', 'content-range', 'content-type', 'accept-ranges'].includes(key.toLowerCase())) {
                // Fix mime type from YouTube to make HTML5 Audio happy
                if (key.toLowerCase() === 'content-type') {
                    value = format.acodec === 'opus' ? 'audio/webm' : 'audio/mp4';
                }
                res.setHeader(key, value);
            }
        });
        res.status(streamRes.status); // 200 or 206 (Partial Content)

        streamRes.body.pipe(res);

    } catch (err) {
        console.error(`[AudioProxy] Stream piping error for ${videoId}:`, err.message);
        if (!res.headersSent) {
            res.status(500).send('Error piping stream');
        }
    }
});

// 3. Search
apiRouter.get('/search/:query', async (req, res) => {
    const query = req.params.query;
    if (!query) {
        return res.status(400).json({ error: 'Query is required' });
    }

    try {
        console.log(`[AudioProxy] Searching for: ${query}`);
        
        const results = await yts({ query, pageStart: 1, pageEnd: 1 });
        
        if (!results || !results.videos || results.videos.length === 0) {
            return res.status(404).json({ error: 'No videos found' });
        }

        const mappedResults = results.videos.slice(0, 5).map(v => ({
            id: v.videoId,
            title: v.title,
            channel: { name: v.author?.name },
            duration: { lengthSec: v.seconds }
        }));

        res.json(mappedResults);
    } catch (err) {
        console.error(`[AudioProxy] Search error for "${query}":`, err.message);
        res.status(500).json({ error: err.message });
    }
});

// Serve React App
app.use(express.static(path.join(__dirname, '../dist')));

// SPA Fallback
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
