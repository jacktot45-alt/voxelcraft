// color.js — HEX ↔ RGB ↔ HSL with live preview + palette.
import { $, $$, copyText, toast, el } from '../ui.js';

export function initColor() {
  const picker = $('#colorPicker');
  const preview = $('#colorPreview');
  const hexI = $('#cHex'), rgbI = $('#cRgb'), hslI = $('#cHsl');
  const swatches = $('#swatches');
  let rgb = { r: 108, g: 140, b: 255 };

  function render(source) {
    const hex = rgbToHex(rgb);
    const { h, s, l } = rgbToHsl(rgb);
    if (source !== 'hex') hexI.value = hex.toUpperCase();
    if (source !== 'rgb') rgbI.value = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
    if (source !== 'hsl') hslI.value = `hsl(${h}, ${s}%, ${l}%)`;
    if (source !== 'picker') picker.value = hex;
    preview.style.background = hex;
    buildSwatches(rgb);
  }
  function buildSwatches({ r, g, b }) {
    const { h, s } = rgbToHsl({ r, g, b });
    swatches.innerHTML = '';
    for (const l of [92, 78, 64, 50, 36, 22]) {
      const c = hslToRgb(h, s, l);
      const hex = rgbToHex(c);
      const sw = el('button', { class: 'swatch', title: hex, style: `background:${hex}` });
      sw.onclick = () => { rgb = c; render(); copyText(hex); toast(`Copied ${hex}`, 'ok', 1400); };
      swatches.append(sw);
    }
  }

  picker.addEventListener('input', () => { rgb = hexToRgb(picker.value); render('picker'); });
  hexI.addEventListener('input', () => { const c = hexToRgb(hexI.value); if (c) { rgb = c; render('hex'); } });
  rgbI.addEventListener('input', () => { const c = parseRgb(rgbI.value); if (c) { rgb = c; render('rgb'); } });
  hslI.addEventListener('input', () => { const c = parseHsl(hslI.value); if (c) { rgb = c; render('hsl'); } });
  [hexI, rgbI, hslI].forEach(inp => inp.addEventListener('focus', () => inp.select()));

  render();
}

/* ---- math ---- */
function clamp(n, a = 0, b = 255) { return Math.max(a, Math.min(b, n)); }
function hexToRgb(hex) {
  hex = String(hex).trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) hex = hex.split('').map(c => c + c).join('');
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) return null;
  return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
}
function rgbToHex({ r, g, b }) { return '#' + [r, g, b].map(v => clamp(Math.round(v)).toString(16).padStart(2, '0')).join(''); }
function parseRgb(str) {
  const m = String(str).match(/(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  return m ? { r: clamp(+m[1]), g: clamp(+m[2]), b: clamp(+m[3]) } : null;
}
function parseHsl(str) {
  const m = String(str).match(/(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)%?[,\s]+(\d+(?:\.\d+)?)%?/);
  return m ? hslToRgb(+m[1], +m[2], +m[3]) : null;
}
function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  const d = max - min;
  if (d) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}
function hslToRgb(h, s, l) {
  h = (h % 360 + 360) % 360; s /= 100; l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
}
