// app.js — orchestrates the Files view: drop/queue/convert/preview/history + wires up tools.
import { $, $$, el, initTheme, initViews, showView, initTabGroup, toast, fmtBytes } from './ui.js';
import * as registry from './core/registry.js';
import { download, downloadAllZip } from './core/download.js';
import { PRESETS } from './presets.js';
import { initColor } from './tools/color.js';
import { initUnits } from './tools/units.js';
import { initEncoding } from './tools/encoding.js';
import { initDataView } from './tools/dataview.js';

const IMG_TYPES = new Set(['png', 'jpg', 'webp', 'gif', 'bmp', 'svg', 'ico']);
let queue = [];
let history = [];
let uid = 0;

boot();

function boot() {
  initTheme();
  initViews();
  initTabGroup('#encTabs', '.subpanel');
  initColor();
  initUnits();
  initEncoding();
  initDataView();
  initDropzone();
  renderPresets();
  initKeyboard();
  initModal();

  $('#clearQueue').onclick = clearQueue;
  $('#convertAll').onclick = onConvertAll;
}

/* ================= drop zone ================= */
function initDropzone() {
  const dz = $('#dropzone'), input = $('#fileInput');
  dz.addEventListener('click', () => input.click());
  dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => { addFiles([...input.files]); input.value = ''; });

  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('dragover'); }));
  dz.addEventListener('dragleave', (e) => { if (e.target === dz) dz.classList.remove('dragover'); });
  dz.addEventListener('drop', (e) => {
    e.preventDefault(); dz.classList.remove('dragover');
    addFiles([...(e.dataTransfer?.files || [])]);
  });
  // prevent the browser from opening files dropped outside the zone
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());
}

/* ================= queue ================= */
function addFiles(files) {
  if (!files.length) return;
  for (const file of files) {
    const det = registry.detect(file);
    const item = { id: ++uid, file, det, target: null, options: {}, status: 'idle', result: null, thumbUrl: null, dom: null };
    if (det) { item.target = registry.targetsFor(det.format)[0]?.id || null; }
    queue.push(item);
    renderItem(item);
  }
  updateQueueVisibility();
  updateConvertAllLabel();
}

function renderItem(item) {
  const list = $('#filelist');
  const supported = !!item.det;
  const format = item.det?.format;

  const thumb = el('div', { class: 'file-thumb' });
  if (supported && IMG_TYPES.has(format) && format !== 'svg') {
    item.thumbUrl = URL.createObjectURL(item.file);
    thumb.append(el('img', { src: item.thumbUrl, alt: '', loading: 'lazy' }));
  } else {
    thumb.textContent = supported ? registry.iconFor(format) : '❔';
  }

  const badge = el('span', { class: 'file-badge' }, supported ? registry.labelFor(format) : 'Unknown');
  const meta = el('div', { class: 'file-meta' }, badge, el('span', {}, fmtBytes(item.file.size)));
  const main = el('div', { class: 'file-main' },
    el('div', { class: 'file-name', title: item.file.name }, item.file.name), meta);

  const controls = el('div', { class: 'file-controls' });
  let select = null, actionBtn = null;
  const targets = supported ? registry.targetsFor(format) : [];

  if (targets.length) {
    controls.append(el('span', { class: 'arrow' }, '→'));
    select = el('select', { 'aria-label': 'Target format' });
    for (const t of targets) select.append(el('option', { value: t.id }, t.label));
    select.value = item.target;
    select.addEventListener('change', () => { item.target = select.value; item.result = null; setAction(item, 'convert'); setStatus(item, '', ''); setBar(item, 0); updateConvertAllLabel(); });
    controls.append(select);

    if (item.det.category === 'model3d') {
      const pv = el('button', { class: 'btn btn-ghost btn-sm', title: 'Preview in 3D' }, '👁');
      pv.onclick = () => openPreview(item);
      controls.append(pv);
    }
    actionBtn = el('button', { class: 'btn btn-primary btn-sm action' }, 'Convert');
    actionBtn.onclick = () => onAction(item);
    controls.append(actionBtn);
  } else {
    controls.append(el('span', { class: 'file-meta' }, supported ? 'Export only' : 'Unsupported'));
  }

  const removeBtn = el('button', { class: 'icon-btn btn-icon', 'aria-label': 'Remove' }, '✕');
  removeBtn.onclick = () => removeItem(item);
  controls.append(removeBtn);

  const progressWrap = el('div', { class: 'file-progress' }, el('span'));
  const status = el('div', { class: 'file-status' });

  const root = el('li', { class: 'fileitem' }, thumb, main, controls, progressWrap, status);
  item.dom = { root, bar: progressWrap.firstChild, status, select, actionBtn, thumb };
  list.append(root);
}

function setBar(item, p) { if (item.dom?.bar) item.dom.bar.style.width = `${Math.round(p * 100)}%`; }
function setStatus(item, msg, kind) {
  if (!item.dom) return;
  item.dom.status.textContent = msg;
  item.dom.status.className = 'file-status' + (kind ? ' ' + kind : '');
}
function setAction(item, mode) {
  const b = item.dom?.actionBtn;
  if (!b) return;
  b.disabled = false;
  b.innerHTML = '';
  if (mode === 'convert') { b.className = 'btn btn-primary btn-sm action'; b.textContent = 'Convert'; }
  else if (mode === 'working') { b.className = 'btn btn-primary btn-sm action'; b.disabled = true; b.append(el('span', { class: 'spinner' })); }
  else if (mode === 'download') { b.className = 'btn btn-download btn-sm action'; b.textContent = 'Download'; }
}

async function onAction(item) {
  if (item.result) { download(item.result.blob, item.result.filename); return; }
  await convertItem(item);
}

async function convertItem(item) {
  if (!item.target || item.status === 'working') return;
  item.status = 'working';
  setAction(item, 'working');
  setBar(item, 0.02);
  setStatus(item, 'Preparing…', '');
  try {
    const out = await registry.convert(
      item.file, item.det.format, item.target, item.options,
      (p) => setBar(item, p),
      (s) => setStatus(item, s, ''),
    );
    item.result = out;
    setBar(item, 1);
    setStatus(item, `Done · ${registry.labelFor(item.target)} · ${fmtBytes(out.blob.size)}`, 'done');
    setAction(item, 'download');
    addHistory(item, out);
    toast(`Converted to ${registry.labelFor(item.target)}`, 'ok', 1600);
  } catch (e) {
    console.error(e);
    setStatus(item, e.message || 'Conversion failed', 'error');
    setAction(item, 'convert');
    toast(e.message || 'Conversion failed', 'err', 3200);
  } finally {
    item.status = 'idle';
    updateConvertAllLabel();
  }
}

function removeItem(item) {
  if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
  item.dom?.root.remove();
  queue = queue.filter(q => q !== item);
  updateQueueVisibility();
  updateConvertAllLabel();
}
function clearQueue() {
  for (const it of queue) if (it.thumbUrl) URL.revokeObjectURL(it.thumbUrl);
  queue = [];
  $('#filelist').innerHTML = '';
  updateQueueVisibility();
}
function updateQueueVisibility() { $('#queue').hidden = queue.length === 0; }

async function onConvertAll() {
  const targeted = queue.filter(it => it.target);
  const pending = targeted.filter(it => !it.result);
  if (pending.length) {
    for (const it of pending) await convertItem(it); // sequential — friendlier to ffmpeg/3D
  } else if (targeted.length > 1) {
    await downloadAllZip(targeted.map(it => it.result));
  } else if (targeted.length === 1) {
    download(targeted[0].result.blob, targeted[0].result.filename);
  }
}
function updateConvertAllLabel() {
  const btn = $('#convertAll');
  const targeted = queue.filter(it => it.target);
  const allDone = targeted.length && targeted.every(it => it.result);
  btn.textContent = allDone ? (targeted.length > 1 ? 'Download all (.zip)' : 'Download') : 'Convert all';
  btn.disabled = targeted.length === 0;
}

/* ================= presets ================= */
function renderPresets() {
  const wrap = $('#presets');
  for (const p of PRESETS) {
    const chip = el('button', { class: 'preset-chip', title: p.hint },
      el('span', { class: 'emoji' }, p.emoji), p.label);
    chip.onclick = () => applyPreset(p);
    wrap.append(chip);
  }
}
async function applyPreset(preset) {
  const matches = queue.filter(it => it.det && preset.applies(it.det.category)
    && registry.targetsFor(it.det.format).some(t => t.id === preset.target));
  if (!matches.length) { toast('Add matching files first, then tap the preset', 'info', 2600); return; }
  for (const it of matches) {
    it.target = preset.target;
    it.options = { ...preset.options };
    it.result = null;
    if (it.dom?.select) it.dom.select.value = preset.target;
    setAction(it, 'convert');
  }
  for (const it of matches) await convertItem(it);
}

/* ================= history ================= */
function addHistory(item, out) {
  history.unshift({ name: out.filename, from: registry.labelFor(item.det.format), to: registry.labelFor(item.target), size: out.blob.size, blob: out.blob, when: Date.now() });
  history = history.slice(0, 10);
  renderHistory();
}
function renderHistory() {
  const list = $('#historylist');
  $('#history').hidden = history.length === 0;
  list.innerHTML = '';
  for (const h of history) {
    const dl = el('button', { class: 'btn btn-ghost btn-sm' }, 'Download');
    dl.onclick = () => download(h.blob, h.name);
    list.append(el('li', { class: 'fileitem' },
      el('div', { class: 'file-thumb' }, '✓'),
      el('div', { class: 'file-main' },
        el('div', { class: 'file-name', title: h.name }, h.name),
        el('div', { class: 'file-meta' },
          el('span', { class: 'file-badge' }, `${h.from} → ${h.to}`),
          el('span', {}, fmtBytes(h.size)))),
      el('div', { class: 'file-controls' }, dl)));
  }
}

/* ================= 3D preview modal ================= */
let currentDispose = null;
function initModal() {
  $('#modelClose').onclick = closeModal;
  $('#modelModal').addEventListener('click', (e) => { if (e.target.id === 'modelModal') closeModal(); });
}
async function openPreview(item) {
  const modal = $('#modelModal'), viewer = $('#viewer'), meta = $('#modelMeta');
  $('#modelTitle').textContent = item.file.name;
  meta.textContent = 'Loading 3D engine…';
  viewer.innerHTML = '';
  modal.hidden = false;
  try {
    const { loadModel, renderPreview } = await import('./converters/model3d.js');
    const object = await loadModel(item.file, item.det.format);
    const { dispose, stats } = await renderPreview(object, viewer);
    currentDispose = dispose;
    meta.textContent = `${stats.triangles.toLocaleString()} triangles · bounds ${stats.size.join(' × ')} · drag to orbit, scroll to zoom`;
  } catch (e) {
    console.error(e);
    meta.textContent = 'Could not render this model: ' + (e.message || e);
  }
}
function closeModal() {
  $('#modelModal').hidden = true;
  if (currentDispose) { currentDispose(); currentDispose = null; }
  $('#viewer').innerHTML = '';
}

/* ================= keyboard / clipboard ================= */
function initKeyboard() {
  document.addEventListener('paste', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return; // let inputs handle their own paste
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { showView('files'); addFiles(files); toast('Pasted from clipboard', 'info', 1600); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#modelModal').hidden) closeModal();
  });
}
