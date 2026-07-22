// audio.js — WAV ↔ MP3 ↔ OGG.
// WAV output is encoded natively via Web Audio (no engine load); MP3/OGG use ffmpeg.wasm.
import { runFFmpeg } from '../lib/ffmpeg.js';

const formats = {
  wav:  { label: 'WAV',  ext: 'wav',  mime: 'audio/wav' },
  mp3:  { label: 'MP3',  ext: 'mp3',  mime: 'audio/mpeg' },
  ogg:  { label: 'OGG',  ext: 'ogg',  mime: 'audio/ogg' },
  // source-only formats (readable via ffmpeg, never offered as a target)
  m4a:  { label: 'M4A',  ext: 'm4a',  mime: 'audio/mp4' },
  aac:  { label: 'AAC',  ext: 'aac',  mime: 'audio/aac' },
  flac: { label: 'FLAC', ext: 'flac', mime: 'audio/flac' },
  weba: { label: 'WEBA', ext: 'weba', mime: 'audio/webm' },
};
const EXT2ID = { wav: 'wav', wave: 'wav', mp3: 'mp3', ogg: 'ogg', oga: 'ogg', m4a: 'm4a', aac: 'aac', flac: 'flac', weba: 'weba' };
const TARGETS = ['wav', 'mp3', 'ogg'];

export default {
  category: 'audio',
  icon: '🎵',
  formats,
  detect(file, ext, mime) {
    if (EXT2ID[ext]) return EXT2ID[ext];
    if (mime.startsWith('audio/')) return mime.includes('wav') ? 'wav' : mime.includes('mpeg') ? 'mp3' : mime.includes('ogg') ? 'ogg' : 'wav';
    return null;
  },
  targets(from) { return TARGETS.filter(t => t !== from); },
  async convert(file, from, to, opts, onProgress, onStatus) {
    const base = file.name.replace(/\.[^.]+$/, '') || 'audio';
    if (to === 'wav') {
      onProgress?.(0.1);
      const blob = await decodeToWav(file, onProgress);
      return { blob, filename: `${base}.wav` };
    }
    const inName = `in.${(EXT2ID[extOf(file.name)] || 'dat')}`;
    let args;
    if (to === 'mp3') args = ['-vn', '-c:a', 'libmp3lame', '-b:a', String(opts.bitrate || 192) + 'k'];
    else /* ogg */    args = ['-vn', '-c:a', 'libvorbis', '-q:a', '5'];
    const bytes = await runFFmpeg(file, inName, args, `out.${to}`, onProgress, onStatus);
    onProgress?.(1);
    return { blob: new Blob([bytes], { type: formats[to].mime }), filename: `${base}.${formats[to].ext}` };
  },
};

function extOf(n = '') { const m = /\.([a-z0-9]+)$/i.exec(n); return m ? m[1].toLowerCase() : ''; }

/* ---- native WAV encoding via Web Audio ---- */
async function decodeToWav(file, onProgress) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  try {
    const audio = await ctx.decodeAudioData(await file.arrayBuffer());
    onProgress?.(0.6);
    return encodeWav(audio);
  } finally { ctx.close?.(); }
}
function encodeWav(audio) {
  const numCh = audio.numberOfChannels, len = audio.length, sr = audio.sampleRate;
  const blockAlign = numCh * 2, dataSize = len * blockAlign;
  const buf = new ArrayBuffer(44 + dataSize);
  const dv = new DataView(buf);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); dv.setUint32(4, 36 + dataSize, true); ws(8, 'WAVE');
  ws(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
  dv.setUint16(22, numCh, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * blockAlign, true);
  dv.setUint16(32, blockAlign, true); dv.setUint16(34, 16, true);
  ws(36, 'data'); dv.setUint32(40, dataSize, true);
  const chans = [];
  for (let c = 0; c < numCh; c++) chans.push(audio.getChannelData(c));
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      let s = Math.max(-1, Math.min(1, chans[c][i]));
      dv.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      off += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}
