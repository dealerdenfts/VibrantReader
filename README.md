# VibeReader

Electron desktop manga/comic reader (CBZ/ZIP) with an AI Music Director powered by Google Gemini and YouTube audio via a local yt-dlp proxy.

## Features

- Local library via File System Access API + SQLite WASM (OPFS)
- CBZ/ZIP reading with Web Worker streaming extraction (low RAM)
- AI Music Director: Gemini scene analysis + YouTube soundtrack crossfade
- Ambient reading modes, character panel (Anilist), pixel-art UI

## Requirements

- Node.js 20+
- For audio: `yt-dlp` (bundled via `youtube-dl-exec`; Python optional with `YOUTUBE_DL_SKIP_PYTHON_CHECK=1`)
- Gemini API key (Music Director, configured in Settings)

## Setup

```bash
npm install
# Windows without Python:
$env:YOUTUBE_DL_SKIP_PYTHON_CHECK=1; npm install
```

## Development

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite (:5173) + audio proxy (:3456) |
| `npm run dev:electron` | Vite + Electron (devtools) |
| `npm run build` | TypeScript + Vite production build |
| `npm run build:electron` | Full build + NSIS installer → `dist_electron/` |
| `npm test` | Vitest unit tests |
| `npm run lint` | ESLint |

## Architecture

```
Dashboard/Library → WorkerOrchestrator → ArchiveWorker (CBZ extract)
                 → ReaderPage (paginated) or ReaderCanvas (webtoon scroll)
                 → MusicDirectorEngine → Gemini + YouTube proxy
```

See [AGENTS.md](./AGENTS.md) for detailed developer reference.

## Security notes

- Gemini API key stored with Electron `safeStorage` when packaged; localStorage fallback in web dev
- API calls use `x-goog-api-key` header (not query string)
- Audio proxy CORS restricted to localhost origins
