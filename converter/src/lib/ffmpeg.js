// ffmpeg.js — lazy singleton wrapper around ffmpeg.wasm (single-threaded core).
// Everything runs locally in a WebAssembly sandbox; no data is uploaded.
const FFMPEG_ESM = 'https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js';
const UTIL_ESM   = 'https://cdn.jsdelivr.net/npm/@ffmpeg/util@0.12.1/dist/esm/index.js';
const CORE_BASE  = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm';

let _ff = null;
let _loading = null;
let _util = null;

async function util() { return _util || (_util = await import(UTIL_ESM)); }

/** Returns a loaded FFmpeg instance (loads core+wasm on first call). */
export async function getFFmpeg(onStatus) {
  if (_ff) return _ff;
  if (_loading) return _loading;
  _loading = (async () => {
    onStatus?.('Loading converter engine…');
    const { FFmpeg } = await import(FFMPEG_ESM);
    const { toBlobURL } = await util();
    const ff = new FFmpeg();
    // Single-threaded core: no SharedArrayBuffer / COOP-COEP headers required,
    // so it works on plain static hosting like GitHub Pages. The class derives
    // its module-worker from its own CDN URL (cross-origin OK via jsDelivr CORS),
    // so we must NOT override classWorkerURL with a blob (that breaks the
    // worker's relative imports).
    const [coreURL, wasmURL] = await Promise.all([
      toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, 'text/javascript'),
      toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
    ]);
    await ff.load({ coreURL, wasmURL });
    _ff = ff;
    return ff;
  })();
  try { return await _loading; }
  catch (e) { _loading = null; throw new Error('Could not load the media engine (needs internet on first use).'); }
}

/**
 * Run ffmpeg on a single input file.
 * @param {File|Blob} file
 * @param {string} inName   e.g. 'in.mp4'
 * @param {string[]} args   ffmpeg args between input and output, e.g. ['-b:a','192k']
 * @param {string} outName  e.g. 'out.mp3'
 * @param {(p:number)=>void} onProgress  0..1
 * @param {(s:string)=>void} onStatus
 */
export async function runFFmpeg(file, inName, args, outName, onProgress, onStatus) {
  const ff = await getFFmpeg(onStatus);
  const { fetchFile } = await util();
  const prog = ({ progress }) => { if (progress >= 0 && progress <= 1) onProgress?.(0.1 + progress * 0.85); };
  ff.on('progress', prog);
  onStatus?.('Converting…');
  try {
    await ff.writeFile(inName, await fetchFile(file));
    await ff.exec(['-i', inName, ...args, outName]);
    const data = await ff.readFile(outName);
    await ff.deleteFile(inName).catch(() => {});
    await ff.deleteFile(outName).catch(() => {});
    return new Uint8Array(data.buffer || data);
  } finally {
    ff.off?.('progress', prog);
  }
}
