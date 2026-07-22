// encoding.js — Base64, URL encode/decode, timestamp conversion.
import { $, toast, copyText } from '../ui.js';

export function initEncoding() {
  initBase64();
  initUrl();
  initTimestamp();
}

/* ---- Base64 (UTF-8 safe) ---- */
function initBase64() {
  const inp = $('#b64Input'), outp = $('#b64Output');
  $('#b64Encode').onclick = () => {
    try { outp.value = b64encode(inp.value); }
    catch { toast('Could not encode', 'err'); }
  };
  $('#b64Decode').onclick = () => {
    try { inp.value = b64decode(outp.value); }
    catch { toast('Invalid Base64', 'err'); }
  };
  $('#b64Swap').onclick = () => { const t = inp.value; inp.value = outp.value; outp.value = t; };
}
function b64encode(str) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(str)));
}
function b64decode(b64) {
  const bin = atob(b64.trim());
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/* ---- URL ---- */
function initUrl() {
  const inp = $('#urlInput'), outp = $('#urlOutput'), comp = $('#urlComponent');
  $('#urlEncode').onclick = () => { outp.value = comp.checked ? encodeURIComponent(inp.value) : encodeURI(inp.value); };
  $('#urlDecode').onclick = () => {
    try { inp.value = comp.checked ? decodeURIComponent(outp.value) : decodeURI(outp.value); }
    catch { toast('Invalid encoding', 'err'); }
  };
}

/* ---- Timestamp ---- */
function initTimestamp() {
  const unix = $('#tsUnix'), iso = $('#tsIso'), readout = $('#tsReadout');
  const show = (date) => {
    if (isNaN(date)) { readout.textContent = 'Invalid date'; return; }
    const secs = Math.floor(date.getTime() / 1000);
    readout.textContent =
      `Unix (s):   ${secs}\n` +
      `Unix (ms):  ${date.getTime()}\n` +
      `ISO 8601:   ${date.toISOString()}\n` +
      `UTC:        ${date.toUTCString()}\n` +
      `Local:      ${date.toString()}\n` +
      `Relative:   ${relative(date)}`;
  };
  unix.addEventListener('input', () => {
    const n = Number(unix.value);
    if (!unix.value) return;
    const ms = Math.abs(n) < 1e11 ? n * 1000 : n; // seconds vs ms heuristic
    const d = new Date(ms);
    iso.value = isNaN(d) ? '' : d.toISOString();
    show(d);
  });
  iso.addEventListener('input', () => {
    if (!iso.value) return;
    const d = new Date(iso.value);
    unix.value = isNaN(d) ? '' : Math.floor(d.getTime() / 1000);
    show(d);
  });
  $('#tsNow').onclick = () => {
    const d = new Date();
    unix.value = Math.floor(d.getTime() / 1000);
    iso.value = d.toISOString();
    show(d);
  };
  show(new Date());
}
function relative(date) {
  const diff = date.getTime() - Date.now();
  const abs = Math.abs(diff);
  const units = [['year', 31557600000], ['day', 86400000], ['hour', 3600000], ['minute', 60000], ['second', 1000]];
  for (const [name, ms] of units) {
    if (abs >= ms || name === 'second') {
      const v = Math.round(diff / ms);
      return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(v, name);
    }
  }
  return 'now';
}
