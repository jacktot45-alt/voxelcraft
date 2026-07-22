// image.js — raster/vector image conversion via Canvas.
// PNG · JPG · WEBP · GIF · BMP · SVG · ICO, with resize + quality options.
const GIFENC = 'https://cdn.jsdelivr.net/npm/gifenc@1.0.3/dist/gifenc.esm.js';

const formats = {
  png:  { label: 'PNG',  ext: 'png',  mime: 'image/png' },
  jpg:  { label: 'JPG',  ext: 'jpg',  mime: 'image/jpeg' },
  webp: { label: 'WEBP', ext: 'webp', mime: 'image/webp' },
  gif:  { label: 'GIF',  ext: 'gif',  mime: 'image/gif' },
  bmp:  { label: 'BMP',  ext: 'bmp',  mime: 'image/bmp' },
  svg:  { label: 'SVG',  ext: 'svg',  mime: 'image/svg+xml' },
  ico:  { label: 'ICO',  ext: 'ico',  mime: 'image/x-icon' },
};

const EXT2ID = { png: 'png', jpg: 'jpg', jpeg: 'jpg', jfif: 'jpg', webp: 'webp', gif: 'gif', bmp: 'bmp', dib: 'bmp', svg: 'svg', ico: 'ico', cur: 'ico' };
const MIME2ID = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/bmp': 'bmp', 'image/svg+xml': 'svg', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico' };

const ALL = Object.keys(formats);

export default {
  category: 'image',
  icon: '🖼️',
  formats,
  detect(file, ext, mime) {
    return EXT2ID[ext] || MIME2ID[mime] || null;
  },
  targets(from) {
    // any image → any image; self kept LAST so it's selectable for resize/
    // recompress (and preset-driven) but never the default target.
    return [...ALL.filter(f => f !== from), from];
  },
  async convert(file, from, to, opts = {}, onProgress) {
    onProgress?.(0.1);
    const bitmap = await toBitmap(file, from);
    const { canvas, ctx, w, h } = drawToCanvas(bitmap, { ...opts, flatten: to === 'jpg' || to === 'bmp' });
    onProgress?.(0.5);
    const q = opts.quality ?? 0.92;
    const base = file.name.replace(/\.[^.]+$/, '') || 'image';
    let blob;
    switch (to) {
      case 'png':  blob = await canvasBlob(canvas, 'image/png'); break;
      case 'jpg':  blob = await canvasBlob(canvas, 'image/jpeg', q); break;
      case 'webp': blob = await canvasBlob(canvas, 'image/webp', q); break;
      case 'bmp':  blob = encodeBMP(ctx.getImageData(0, 0, w, h)); break;
      case 'gif':  blob = await encodeGIF(ctx.getImageData(0, 0, w, h), w, h); break;
      case 'svg':  blob = await encodeSVG(canvas, w, h); break;
      case 'ico':  blob = await encodeICO(bitmap, opts); break;
      default: throw new Error(`Unsupported target: ${to}`);
    }
    onProgress?.(1);
    return { blob, filename: `${base}.${formats[to].ext}` };
  },
};

/* ---------------- decode ---------------- */
async function toBitmap(file, from) {
  const url = URL.createObjectURL(file);
  try {
    if (from === 'svg') return await loadViaImg(url); // Image rasterizes SVG
    if ('createImageBitmap' in window) {
      try { return await createImageBitmap(file); } catch { /* fall through */ }
    }
    return await loadViaImg(url);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}
function loadViaImg(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Could not decode this image'));
    img.src = url;
  });
}

/* ---------------- draw + resize ---------------- */
function drawToCanvas(bitmap, opts) {
  let w = bitmap.width || bitmap.naturalWidth || 0;
  let h = bitmap.height || bitmap.naturalHeight || 0;
  if (!w || !h) { w = h = 512; } // SVG without intrinsic size

  const max = Number(opts.maxSize) || 0;
  if (max && (w > max || h > max)) {
    const s = Math.min(max / w, max / h);
    w = Math.max(1, Math.round(w * s));
    h = Math.max(1, Math.round(h * s));
  }
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (opts.flatten) { ctx.fillStyle = opts.background || '#ffffff'; ctx.fillRect(0, 0, w, h); }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, w, h);
  return { canvas, ctx, w, h };
}

function canvasBlob(canvas, mime, quality) {
  return new Promise((res, rej) => {
    canvas.toBlob(b => b ? res(b) : rej(new Error(`Browser cannot encode ${mime}`)), mime, quality);
  });
}

/* ---------------- BMP (24-bit) ---------------- */
function encodeBMP(imageData) {
  const { width: w, height: h, data } = imageData;
  const rowSize = (w * 3 + 3) & ~3;      // padded to 4 bytes
  const pixelArraySize = rowSize * h;
  const fileSize = 54 + pixelArraySize;
  const buf = new ArrayBuffer(fileSize);
  const dv = new DataView(buf);
  // BITMAPFILEHEADER
  dv.setUint16(0, 0x4D42, true);          // 'BM'
  dv.setUint32(2, fileSize, true);
  dv.setUint32(10, 54, true);             // pixel data offset
  // BITMAPINFOHEADER
  dv.setUint32(14, 40, true);
  dv.setInt32(18, w, true);
  dv.setInt32(22, h, true);               // positive => bottom-up
  dv.setUint16(26, 1, true);
  dv.setUint16(28, 24, true);
  dv.setUint32(34, pixelArraySize, true);
  dv.setInt32(38, 2835, true);            // 72 DPI
  dv.setInt32(42, 2835, true);
  const bytes = new Uint8Array(buf);
  for (let y = 0; y < h; y++) {
    let p = 54 + (h - 1 - y) * rowSize;   // flip vertically
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      bytes[p++] = data[i + 2];           // B
      bytes[p++] = data[i + 1];           // G
      bytes[p++] = data[i];               // R
    }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

/* ---------------- GIF (single frame, quantized) ---------------- */
async function encodeGIF(imageData, w, h) {
  const { GIFEncoder, quantize, applyPalette } = await import(GIFENC);
  const palette = quantize(imageData.data, 256);
  const index = applyPalette(imageData.data, palette);
  const enc = GIFEncoder();
  enc.writeFrame(index, w, h, { palette });
  enc.finish();
  return new Blob([enc.bytes()], { type: 'image/gif' });
}

/* ---------------- SVG (raster embedded) ---------------- */
async function encodeSVG(canvas, w, h) {
  const dataUrl = canvas.toDataURL('image/png');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<image width="${w}" height="${h}" href="${dataUrl}"/></svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}

/* ---------------- ICO (PNG payload) ---------------- */
async function encodeICO(bitmap, opts) {
  const size = Math.min(256, Number(opts.icoSize) || 256);
  const { canvas } = drawToCanvas(bitmap, { maxSize: size });
  const png = new Uint8Array(await (await canvasBlob(canvas, 'image/png')).arrayBuffer());
  const header = new ArrayBuffer(6 + 16);
  const dv = new DataView(header);
  dv.setUint16(0, 0, true);               // reserved
  dv.setUint16(2, 1, true);               // type: icon
  dv.setUint16(4, 1, true);               // count
  const dim = canvas.width >= 256 ? 0 : canvas.width;
  dv.setUint8(6, dim);                     // width  (0 => 256)
  dv.setUint8(7, canvas.height >= 256 ? 0 : canvas.height);
  dv.setUint8(8, 0);                       // palette
  dv.setUint8(9, 0);                       // reserved
  dv.setUint16(10, 1, true);               // planes
  dv.setUint16(12, 32, true);              // bpp
  dv.setUint32(14, png.length, true);      // size of image data
  dv.setUint32(18, 22, true);              // offset
  return new Blob([header, png], { type: 'image/x-icon' });
}
