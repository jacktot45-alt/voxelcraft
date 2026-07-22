# Convert — Anything to Anything

A **privacy-first, 100% client-side** file & data converter. Everything runs in your
browser via JavaScript, WebAssembly and native browser APIs — **your files never
leave your device**. No backend, no uploads, no sign-up, no tracking.

![status](https://img.shields.io/badge/status-live-6c8cff) ![client-side](https://img.shields.io/badge/100%25-client--side-a06cff)

## What it converts

| Category | Conversions |
|---|---|
| **Images** | PNG · JPG · WEBP · GIF · BMP · SVG · ICO — plus resize & quality/compression |
| **Documents** | TXT · Markdown · HTML · **PDF export** |
| **Data** | JSON · CSV · YAML · XML (+ formatter / minifier in the Data panel) |
| **Audio** | WAV · MP3 · OGG (WAV is encoded natively; MP3/OGG via ffmpeg.wasm) |
| **Video** | MP4 · WEBM · **video → animated GIF** (ffmpeg.wasm) |
| **3D models** | STL · OBJ · PLY · glTF · GLB (+ STEP import) with a **live 3D preview** |
| **Color** | HEX ↔ RGB ↔ HSL with palette generator |
| **Units** | length, mass, temperature, area, volume, speed, data, time |
| **Encoding** | Base64, URL encode/decode, timestamp converter |

## Features

- **Drag & drop** or click to upload, **paste from clipboard** (`Ctrl/Cmd+V`)
- **Automatic source-format detection**; only sensible target formats are shown
- **Batch conversion** with a per-file progress bar; **download all as a ZIP**
- **One-click presets** — *Compress for web*, *3D print ready*, *Video → GIF*, …
- **In-memory history** of recent conversions (nothing is persisted)
- **Dark / light mode** with system-preference detection
- Clean, responsive, mobile-first UI with subtle micro-animations

## How privacy works

The only network requests the app makes are to a public CDN (jsDelivr) to **load the
converter libraries themselves** (three.js, ffmpeg.wasm, jsPDF, marked, js-yaml…).
Your actual files are read with `FileReader` / `fetch(blob)` and processed entirely
in-page — they are never sent anywhere.

## Tech

- Vanilla ES modules — **no build step**. Deploys as plain static files.
- Canvas + `FileReader` for images (with hand-written BMP/ICO encoders and `gifenc`
  for GIF), Web Audio for native WAV, `ffmpeg.wasm` for MP3/OGG/MP4/WEBM/GIF,
  `three.js` loaders + exporters for 3D, `jsPDF`/`marked`/`js-yaml` for documents & data.
- Libraries are lazy-loaded on demand, so the initial page is tiny.

## Run locally

ES modules need to be served over HTTP (not opened as `file://`):

```bash
cd converter
npm start          # python3 http server on :8080
# or: npm run serve # uses `npx serve`
# or any static server, then open http://localhost:8080
```

## Deploy (GitHub Pages)

This folder is fully static. Enable **Pages → Deploy from branch** and the app is
served at `https://<user>.github.io/<repo>/converter/`.

## Browser support

Modern evergreen browsers (Chrome, Edge, Firefox, Safari). Audio/video conversion
requires WebAssembly and downloads the ffmpeg core (~30 MB) on first use.

## License

MIT
