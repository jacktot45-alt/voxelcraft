// dataview.js — the interactive "Data & Text" panel (paste → convert / format).
import { $, toast, copyText } from '../ui.js';
import { parseData, serializeData } from '../converters/data.js';
import { mdToHtml, htmlToText, htmlToMarkdown, textToHtml } from '../converters/document.js';
import { download } from '../core/download.js';

const STRUCTURED = ['json', 'csv', 'yaml', 'xml'];
const TARGET_MAP = {
  json: [['json', 'JSON (pretty)'], ['json-min', 'JSON (minified)'], ['yaml', 'YAML'], ['csv', 'CSV'], ['xml', 'XML']],
  csv:  [['json', 'JSON'], ['yaml', 'YAML'], ['xml', 'XML']],
  yaml: [['json', 'JSON'], ['yaml', 'YAML (normalized)'], ['csv', 'CSV'], ['xml', 'XML']],
  xml:  [['json', 'JSON'], ['yaml', 'YAML'], ['csv', 'CSV']],
  markdown: [['html', 'HTML'], ['txt', 'Plain text']],
  html: [['markdown', 'Markdown'], ['txt', 'Plain text']],
  txt:  [['markdown', 'Markdown'], ['html', 'HTML']],
};
const EXT = { json: 'json', 'json-min': 'json', yaml: 'yaml', csv: 'csv', xml: 'xml', html: 'html', markdown: 'md', txt: 'txt' };
const SAMPLES = {
  json: '{\n  "team": "Convert",\n  "year": 2026,\n  "members": [\n    { "name": "Ada", "role": "lead" },\n    { "name": "Lin", "role": "design" }\n  ]\n}',
  csv: 'name,role,active\nAda,lead,true\nLin,design,true\nSam,eng,false',
  yaml: 'team: Convert\nyear: 2026\nmembers:\n  - name: Ada\n    role: lead\n  - name: Lin\n    role: design',
  xml: '<team name="Convert">\n  <member role="lead">Ada</member>\n  <member role="design">Lin</member>\n</team>',
  markdown: '# Convert\n\nA **privacy-first** file converter.\n\n- Runs in your browser\n- No uploads\n\n> Your files never leave your device.',
  html: '<h1>Convert</h1>\n<p>A <strong>privacy-first</strong> file converter.</p>\n<ul><li>Runs in your browser</li><li>No uploads</li></ul>',
  txt: 'Convert is a privacy-first file converter.\n\nEverything runs locally in your browser.',
};

export function initDataView() {
  const from = $('#dataFrom'), to = $('#dataTo'), input = $('#dataInput'), output = $('#dataOutput'), status = $('#dataStatus');

  function fillTargets() {
    to.innerHTML = '';
    for (const [val, label] of TARGET_MAP[from.value]) {
      const o = document.createElement('option'); o.value = val; o.textContent = label; to.append(o);
    }
  }
  async function run() {
    const text = input.value;
    if (!text.trim()) { output.value = ''; setStatus('', ''); return; }
    try {
      output.value = await convert(from.value, to.value, text);
      setStatus(`Converted ${from.value.toUpperCase()} → ${to.value.replace('-', ' ').toUpperCase()}`, 'ok');
    } catch (e) {
      output.value = '';
      setStatus(e.message || 'Conversion failed', 'error');
    }
  }
  function setStatus(msg, kind) { status.textContent = msg; status.className = 'io-status ' + (kind || ''); }

  from.addEventListener('change', () => { fillTargets(); run(); });
  to.addEventListener('change', run);
  input.addEventListener('input', debounce(run, 250));

  $('#dataPaste').onclick = async () => {
    try { input.value = await navigator.clipboard.readText(); run(); }
    catch { toast('Clipboard not available', 'err'); }
  };
  $('#dataSample').onclick = () => { input.value = SAMPLES[from.value] || ''; run(); };
  $('#dataCopy').onclick = async () => { if (output.value && await copyText(output.value)) toast('Copied', 'ok', 1400); };
  $('#dataDownload').onclick = () => {
    if (!output.value) return toast('Nothing to download', 'err');
    download(new Blob([output.value], { type: 'text/plain' }), `converted.${EXT[to.value] || 'txt'}`);
  };

  fillTargets();
}

async function convert(from, to, text) {
  if (STRUCTURED.includes(from)) {
    const value = await parseData(from, text);
    if (to === 'json-min') return serializeData('json', value, { minify: true });
    return serializeData(to, value);
  }
  // text documents
  if (from === 'markdown') return to === 'html' ? await mdToHtml(text) : htmlToText(await mdToHtml(text));
  if (from === 'html') return to === 'markdown' ? htmlToMarkdown(text) : htmlToText(text);
  if (from === 'txt') return to === 'html' ? textToHtml(text) : text; // txt→markdown ≈ same text
  throw new Error('Unsupported conversion');
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
