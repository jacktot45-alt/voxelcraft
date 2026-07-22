// data.js — structured data conversion: JSON · CSV · YAML · XML
// Exposes reusable parseData()/serializeData() used by both the Files queue and the Data view.
const JSYAML = 'https://cdn.jsdelivr.net/npm/js-yaml@4.1.0/+esm';

const formats = {
  json: { label: 'JSON', ext: 'json', mime: 'application/json' },
  csv:  { label: 'CSV',  ext: 'csv',  mime: 'text/csv' },
  yaml: { label: 'YAML', ext: 'yaml', mime: 'application/yaml' },
  xml:  { label: 'XML',  ext: 'xml',  mime: 'application/xml' },
};
const EXT2ID = { json: 'json', csv: 'csv', tsv: 'csv', yaml: 'yaml', yml: 'yaml', xml: 'xml' };
const IDS = Object.keys(formats);

export const DATA_FORMATS = IDS;

let _yaml = null;
async function yamlLib() { return _yaml || (_yaml = (await import(JSYAML)).default); }

/* ================= public API ================= */
export async function parseData(format, text) {
  switch (format) {
    case 'json': return JSON.parse(text);
    case 'yaml': return (await yamlLib()).load(text);
    case 'csv':  return csvToValue(text);
    case 'xml':  return xmlToValue(text);
    default: throw new Error(`Cannot parse ${format}`);
  }
}
export async function serializeData(format, value, opts = {}) {
  switch (format) {
    case 'json': return JSON.stringify(value, null, opts.minify ? 0 : 2);
    case 'yaml': return (await yamlLib()).dump(value, { noRefs: true, lineWidth: 120 });
    case 'csv':  return valueToCsv(value);
    case 'xml':  return valueToXml(value);
    default: throw new Error(`Cannot serialize to ${format}`);
  }
}

/* ================= converter descriptor ================= */
export default {
  category: 'data',
  icon: '🗂️',
  formats,
  detect(file, ext, mime) {
    if (EXT2ID[ext]) return EXT2ID[ext];
    if (mime === 'application/json') return 'json';
    if (mime === 'text/csv') return 'csv';
    if (mime.includes('yaml')) return 'yaml';
    if (mime === 'application/xml' || mime === 'text/xml') return 'xml';
    return null;
  },
  targets(from) { return IDS.filter(id => id !== from); },
  async convert(file, from, to, opts, onProgress) {
    onProgress?.(0.2);
    const text = await file.text();
    const value = await parseData(from, text);
    onProgress?.(0.6);
    const out = await serializeData(to, value, opts);
    onProgress?.(1);
    const base = file.name.replace(/\.[^.]+$/, '') || 'data';
    return { blob: new Blob([out], { type: formats[to].mime }), filename: `${base}.${formats[to].ext}` };
  },
};

/* ================= CSV ================= */
function parseCsvRows(text) {
  const s = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows = []; let row = [], field = '', inQ = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQ) {
      if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => !(r.length === 1 && r[0] === ''));
}
function coerce(v) {
  if (v === '') return '';
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(v) && v.length < 16) return Number(v);
  return v;
}
function csvToValue(text) {
  const rows = parseCsvRows(text);
  if (!rows.length) return [];
  const header = rows[0];
  return rows.slice(1).map(r => {
    const o = {};
    header.forEach((h, i) => { o[h] = coerce(r[i] ?? ''); });
    return o;
  });
}
function csvCell(v) {
  if (v == null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function valueToCsv(value) {
  let arr = Array.isArray(value) ? value : [value];
  if (arr.every(x => x && typeof x === 'object' && !Array.isArray(x))) {
    const cols = [...new Set(arr.flatMap(o => Object.keys(o)))];
    const lines = [cols.map(csvCell).join(',')];
    for (const o of arr) lines.push(cols.map(c => csvCell(o[c])).join(','));
    return lines.join('\n');
  }
  // array of scalars/arrays
  return arr.map(r => Array.isArray(r) ? r.map(csvCell).join(',') : csvCell(r)).join('\n');
}

/* ================= XML ================= */
function xmlToValue(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const err = doc.querySelector('parsererror');
  if (err) throw new Error('Invalid XML');
  const root = doc.documentElement;
  return { [root.nodeName]: domToObj(root) };
}
function domToObj(node) {
  const obj = {};
  for (const a of node.attributes || []) obj['@' + a.name] = coerce(a.value);
  const els = []; let text = '';
  for (const ch of node.childNodes) {
    if (ch.nodeType === 3 || ch.nodeType === 4) text += ch.nodeValue;
    else if (ch.nodeType === 1) els.push(ch);
  }
  if (!els.length && !node.attributes?.length) return coerce(text.trim());
  for (const ch of els) {
    const key = ch.nodeName, val = domToObj(ch);
    if (key in obj) { if (!Array.isArray(obj[key])) obj[key] = [obj[key]]; obj[key].push(val); }
    else obj[key] = val;
  }
  const t = text.trim();
  if (t) obj['#text'] = coerce(t);
  return obj;
}
function escXml(s) { return String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])); }
function escAttr(s) { return String(s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])); }
function safeTag(k) { return /^[A-Za-z_][\w.-]*$/.test(k) ? k : 'item'; }

function nodeToXml(value, name, depth) {
  const pad = '  '.repeat(depth);
  if (value == null) return `${pad}<${name}/>`;
  if (Array.isArray(value)) return value.map(v => nodeToXml(v, name, depth)).join('\n');
  if (typeof value === 'object') {
    let attrs = '', inner = [], text = '';
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('@')) attrs += ` ${k.slice(1)}="${escAttr(v)}"`;
      else if (k === '#text') text = escXml(v);
      else inner.push(nodeToXml(v, safeTag(k), depth + 1));
    }
    if (!inner.length) return `${pad}<${name}${attrs}>${text}</${name}>`;
    return `${pad}<${name}${attrs}>\n${inner.join('\n')}\n${pad}</${name}>`;
  }
  return `${pad}<${name}>${escXml(value)}</${name}>`;
}
function valueToXml(value) {
  let rootName = 'root', body = value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const keys = Object.keys(value);
    if (keys.length === 1 && value[keys[0]] && typeof value[keys[0]] === 'object') {
      rootName = safeTag(keys[0]); body = value[keys[0]];
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n${nodeToXml(body, rootName, 0)}`;
}
