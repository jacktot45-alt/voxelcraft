// registry.js — aggregates converter categories, detects source format, routes conversions
import imageConv from '../converters/image.js';
import documentConv from '../converters/document.js';
import dataConv from '../converters/data.js';
import audioConv from '../converters/audio.js';
import videoConv from '../converters/video.js';
import modelConv from '../converters/model3d.js';

const categories = [imageConv, documentConv, dataConv, audioConv, videoConv, modelConv];

// Build a global format lookup { id -> { id, label, ext, icon, category } }
export const FORMATS = {};
for (const cat of categories) {
  for (const [id, def] of Object.entries(cat.formats)) {
    FORMATS[id] = { id, category: cat.category, icon: cat.icon, ...def };
  }
}

export function extOf(name = '') {
  const m = /\.([a-z0-9]+)$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : '';
}

/** Detect the source format id for a File. Returns null if unknown. */
export function detect(file) {
  const ext = extOf(file.name);
  const mime = (file.type || '').toLowerCase();
  for (const cat of categories) {
    const id = cat.detect?.(file, ext, mime);
    if (id) return { category: cat.category, format: id, module: cat };
  }
  return null;
}

export function moduleForCategory(category) {
  return categories.find(c => c.category === category) || null;
}

/** List valid target formats for a given source format id. */
export function targetsFor(format) {
  const def = FORMATS[format];
  if (!def) return [];
  const mod = moduleForCategory(def.category);
  const ids = mod?.targets?.(format) ?? [];
  return ids.map(id => FORMATS[id]).filter(Boolean);
}

/** Run a conversion. Returns { blob, filename }. */
export async function convert(file, from, to, opts = {}, onProgress = () => {}) {
  const def = FORMATS[from];
  if (!def) throw new Error('Unknown source format');
  const mod = moduleForCategory(def.category);
  if (!mod?.convert) throw new Error('No converter for this type');
  return mod.convert(file, from, to, opts, onProgress);
}

export function iconFor(format) {
  return FORMATS[format]?.icon || '📄';
}
export function labelFor(format) {
  return FORMATS[format]?.label || (format || '').toUpperCase();
}
