// video.js — MP4 ↔ WEBM and video → animated GIF, via ffmpeg.wasm.
// NB: 'gif' is intentionally NOT registered here; it is owned by image.js so the
// registry keeps a single 'gif' format. Video merely lists it as a valid target.
import { runFFmpeg } from '../lib/ffmpeg.js';

const formats = {
  mp4:  { label: 'MP4',  ext: 'mp4',  mime: 'video/mp4' },
  webm: { label: 'WEBM', ext: 'webm', mime: 'video/webm' },
  // source-only containers
  mov:  { label: 'MOV',  ext: 'mov',  mime: 'video/quicktime' },
  mkv:  { label: 'MKV',  ext: 'mkv',  mime: 'video/x-matroska' },
  avi:  { label: 'AVI',  ext: 'avi',  mime: 'video/x-msvideo' },
};
const EXT2ID = { mp4: 'mp4', m4v: 'mp4', webm: 'webm', mov: 'mov', qt: 'mov', mkv: 'mkv', avi: 'avi' };

export default {
  category: 'video',
  icon: '🎬',
  formats,
  detect(file, ext, mime) {
    if (EXT2ID[ext]) return EXT2ID[ext];
    if (mime.startsWith('video/')) return mime.includes('webm') ? 'webm' : 'mp4';
    return null;
  },
  targets(from) {
    const map = { mp4: ['webm', 'gif'], webm: ['mp4', 'gif'], mov: ['mp4', 'webm', 'gif'], mkv: ['mp4', 'webm', 'gif'], avi: ['mp4', 'webm', 'gif'] };
    return map[from] || ['mp4', 'webm', 'gif'];
  },
  async convert(file, from, to, opts = {}, onProgress, onStatus) {
    const base = file.name.replace(/\.[^.]+$/, '') || 'video';
    const inName = `in.${EXT2ID[extOf(file.name)] || 'mp4'}`;
    let args, outExt = to, mime;
    if (to === 'mp4') {
      args = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '128k'];
      mime = 'video/mp4';
    } else if (to === 'webm') {
      args = ['-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-row-mt', '1', '-deadline', 'realtime', '-cpu-used', '5', '-c:a', 'libopus'];
      mime = 'video/webm';
    } else if (to === 'gif') {
      const fps = opts.fps || 12, width = opts.width || 480;
      args = ['-vf', `fps=${fps},scale=${width}:-1:flags=lanczos`, '-loop', '0', '-an'];
      outExt = 'gif'; mime = 'image/gif';
    } else {
      throw new Error(`Unsupported target: ${to}`);
    }
    const bytes = await runFFmpeg(file, inName, args, `out.${outExt}`, onProgress, onStatus);
    onProgress?.(1);
    return { blob: new Blob([bytes], { type: mime }), filename: `${base}.${outExt}` };
  },
};

function extOf(n = '') { const m = /\.([a-z0-9]+)$/i.exec(n); return m ? m[1].toLowerCase() : ''; }
