# AGENTS.md — VibeReader

Compact reference for OpenCode sessions working in this repo.

## What this is

Electron desktop app for reading manga/comics (CBZ archives) with YouTube music integration. Built with React 19 + TypeScript + Vite + TailwindCSS v4.

## Architecture

- `src/` — React renderer process (frontend)
- `electron/main.js` — Electron main process (ES modules)
- `server/audioProxy.js` — Express server (port 3456) for YouTube audio proxying; imported directly by main.js so it runs inside the Electron main process
- `src/engine/ArchiveWorker.ts` — Web Worker for comic archive extraction (CBZ streaming/unzipping)
- `src/services/db/worker.ts` — Web Worker for SQLite WASM database operations
- `src/services/WorkerOrchestrator.ts` — Bridges UI → ArchiveWorker pipeline

Key execution flow:
1. Dashboard picks a file → `FileService` resolves `FileSystemFileHandle`
2. `WorkerOrchestrator` spawns `ArchiveWorker` with the File
3. Worker streams/unzips pages and returns `ImageBitmap`s via `transfer` API
4. ReaderCanvas displays pages; prefetching is handled by the orchestrator

## Dev commands

| Command | What it does |
|---------|-------------|
| `npm run dev` | Vite dev server + audio proxy server (no Electron) |
| `npm run dev:electron` | Vite + Electron with devtools open |
| `npm run build` | `tsc -b` then Vite production build |
| `npm run build:electron` | Full build + `electron-builder` → `dist_electron/` |
| `npm run lint` | ESLint only |
| `npm run preview` | Vite preview server |

**There is no `npm test` script.** Vitest is installed and there are `.test.ts` files under `src/utils/`, but they are not wired into `package.json`. Run them manually with `npx vitest run` or `npx vitest` if needed.

## Build & tooling quirks

- TypeScript uses **project references**: `tsconfig.json` references `tsconfig.app.json` (src/) and `tsconfig.node.json` (vite.config.ts). `tsc -b` is required; do not run `tsc` without `-b`.
- Vite `base` path switches based on `ELECTRON` env var: `./` for Electron builds, `/` for web. The build script sets this automatically.
- `vite.config.ts` sets COOP/COEP/CORP headers — required for SQLite WASM `SharedArrayBuffer` support.
- `@sqlite.org/sqlite-wasm` is excluded from `optimizeDeps` because it fetches WASM files dynamically and must resolve from original `node_modules` path.
- Vite proxy forwards `/api/audio` → `http://localhost:3456`.
- Workers are spawned with `{ type: 'module' }` (see `WorkerOrchestrator.ts`).

## Router

Uses `HashRouter` (not BrowserRouter) because Electron loads via `file://` or `http://localhost:3456` in production. Deep linking relies on hash-based routes.

## Lazy loading pattern

`App.tsx` lazy-loads heavy page components (`Dashboard`, `ReaderPage`, `LibraryPage`) via dynamic `import()` inside `useEffect`. This prevents module-level Worker instantiation crashes from blocking React mount. Follow this pattern when adding new heavy pages.

## State management

Zustand stores in `src/store/`:
- `useReaderStore.ts` — Reader state (pages, bitmaps, current volume)
- `useMusicStore.ts` — Music/YouTube player state
- `useLayoutStore.ts` — UI layout state

## Database

SQLite WASM via `@sqlite.org/sqlite-wasm` using OPFS (Origin Private File System) when available, falling back to in-memory. All DB operations go through the worker in `src/services/db/worker.ts`. Schema and migrations are self-contained in that file.

## File access

Uses File System Access API (`showDirectoryPicker`, `FileSystemFileHandle`) for local file access. In Electron, permissions are auto-granted in `main.js` via `setPermissionRequestHandler`/`setPermissionCheckHandler`.

## Audio proxy

The proxy server (`server/audioProxy.js`) resolves YouTube video IDs to audio stream URLs using `youtube-dl-exec` (yt-dlp), caches them for 2 hours, and pipes streams to bypass CORS/403. It also serves the static React build in production and handles SPA fallback.

## Packaging

`electron-builder` config is inline in `package.json` under the `build` key. Output goes to `dist_electron/`. `asarUnpack` includes `youtube-dl-exec` binaries so yt-dlp works inside the packaged app.

## Code style notes

- French UI strings are used throughout (`"Initialisation..."`, `"Erreur de chargement"`, etc.). Keep UI copy in French unless explicitly asked to change.
- `noUnusedLocals` and `noUnusedParameters` are enabled in TSConfig — the compiler will error on unused variables.
