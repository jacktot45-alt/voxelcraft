// presets.js — one-click conversion presets.
// Each preset maps applicable source categories to a target + options.
export const PRESETS = [
  {
    id: 'web-image', emoji: '🌐', label: 'Compress for web',
    hint: 'WEBP · max 1920px · quality 82',
    applies: (c) => c === 'image',
    target: 'webp', options: { maxSize: 1920, quality: 0.82 },
  },
  {
    id: 'thumb', emoji: '🖼️', label: 'Thumbnail',
    hint: 'JPG · max 512px',
    applies: (c) => c === 'image',
    target: 'jpg', options: { maxSize: 512, quality: 0.8 },
  },
  {
    id: 'png-lossless', emoji: '✨', label: 'To PNG',
    hint: 'Lossless PNG',
    applies: (c) => c === 'image',
    target: 'png', options: {},
  },
  {
    id: 'print-3d', emoji: '🖨️', label: '3D print ready',
    hint: 'Binary STL export',
    applies: (c) => c === 'model3d',
    target: 'stl', options: {},
  },
  {
    id: 'glb', emoji: '🧊', label: 'Web 3D (GLB)',
    hint: 'Self-contained GLB',
    applies: (c) => c === 'model3d',
    target: 'glb', options: {},
  },
  {
    id: 'to-mp3', emoji: '🎧', label: 'Audio → MP3',
    hint: '192 kbps MP3',
    applies: (c) => c === 'audio',
    target: 'mp3', options: { bitrate: 192 },
  },
  {
    id: 'vid-gif', emoji: '🎞️', label: 'Video → GIF',
    hint: '12 fps · 480px wide',
    applies: (c) => c === 'video',
    target: 'gif', options: { fps: 12, width: 480 },
  },
  {
    id: 'to-pdf', emoji: '📄', label: 'Export PDF',
    hint: 'Document → PDF',
    applies: (c) => c === 'document',
    target: 'pdf', options: {},
  },
];
