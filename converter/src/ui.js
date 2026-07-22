// ui.js — small DOM helpers, theme, toasts, tabs
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) n.append(kid.nodeType ? kid : document.createTextNode(kid));
  return n;
};

/* ---------- theme ---------- */
export function initTheme() {
  const btn = $('#themeToggle');
  btn?.addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    const next = cur === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('conv:theme', next); } catch {}
    window.dispatchEvent(new CustomEvent('themechange', { detail: next }));
  });
}

/* ---------- toasts ---------- */
export function toast(msg, kind = 'info', ms = 2600) {
  const wrap = $('#toastWrap');
  if (!wrap) return;
  const t = el('div', { class: `toast ${kind}` }, el('span', { class: 'dot' }), el('span', {}, msg));
  wrap.append(t);
  const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 300); };
  const timer = setTimeout(kill, ms);
  t.addEventListener('click', () => { clearTimeout(timer); kill(); });
}

/* ---------- view switching ---------- */
export function initViews() {
  const nav = $('#viewnav');
  nav?.addEventListener('click', (e) => {
    const btn = e.target.closest('.viewnav-btn');
    if (!btn) return;
    showView(btn.dataset.view);
  });
}
export function showView(name) {
  $$('.viewnav-btn').forEach(b => b.classList.toggle('is-active', b.dataset.view === name));
  $$('.view').forEach(v => v.classList.toggle('is-active', v.id === `view-${name}`));
  window.dispatchEvent(new CustomEvent('viewchange', { detail: name }));
}

/* ---------- generic tab groups (data-tab) ---------- */
export function initTabGroup(tabsSel, panelSel) {
  const tabs = $(tabsSel);
  tabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    const name = btn.dataset.tab;
    $$('[data-tab]', tabs).forEach(b => b.classList.toggle('is-active', b === btn));
    $$(panelSel).forEach(p => p.classList.toggle('is-active', p.dataset.tab === name));
  });
}

/* ---------- misc ---------- */
export function fmtBytes(n) {
  if (n == null) return '';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n < 10 && i > 0 ? 1 : 0)} ${u[i]}`;
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = el('textarea', {}); ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); return true; } finally { ta.remove(); }
  }
}
