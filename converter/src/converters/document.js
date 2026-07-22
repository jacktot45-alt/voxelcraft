// document.js — TXT · Markdown · HTML · PDF(export)
// Uses `marked` for Markdown and `jsPDF` for PDF, both lazy-loaded.
const MARKED = 'https://cdn.jsdelivr.net/npm/marked@12.0.2/lib/marked.esm.js';
const JSPDF  = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.es.min.js';

const formats = {
  txt:      { label: 'TXT',      ext: 'txt', mime: 'text/plain' },
  markdown: { label: 'Markdown', ext: 'md',  mime: 'text/markdown' },
  html:     { label: 'HTML',     ext: 'html', mime: 'text/html' },
  pdf:      { label: 'PDF',      ext: 'pdf', mime: 'application/pdf' },
};
const EXT2ID = { txt: 'txt', text: 'txt', log: 'txt', md: 'markdown', markdown: 'markdown', mdown: 'markdown', htm: 'html', html: 'html', xhtml: 'html' };

let _marked = null;
async function markedLib() { return _marked || (_marked = (await import(MARKED)).marked); }

export default {
  category: 'document',
  icon: '📝',
  formats,
  detect(file, ext, mime) {
    if (EXT2ID[ext]) return EXT2ID[ext];
    if (mime === 'text/markdown') return 'markdown';
    if (mime === 'text/html') return 'html';
    if (mime === 'text/plain') return 'txt';
    return null; // PDF is export-only
  },
  targets(from) {
    const map = { txt: ['markdown', 'html', 'pdf'], markdown: ['html', 'txt', 'pdf'], html: ['markdown', 'txt', 'pdf'] };
    return map[from] || [];
  },
  async convert(file, from, to, opts, onProgress) {
    onProgress?.(0.2);
    const text = await file.text();
    const base = file.name.replace(/\.[^.]+$/, '') || 'document';
    let out, blob;
    if (to === 'pdf') {
      const blocks = await toBlocks(from, text);
      onProgress?.(0.6);
      blob = await blocksToPdf(blocks);
      onProgress?.(1);
      return { blob, filename: `${base}.pdf` };
    }
    if (to === 'html') out = wrapHtml(from === 'markdown' ? await mdToHtml(text) : blocksToHtmlBody(await toBlocks(from, text)), base);
    else if (to === 'markdown') out = from === 'markdown' ? text : blocksToMarkdown(await toBlocks(from, text));
    else /* txt */ out = from === 'txt' ? text : blocksToText(await toBlocks(from, text));
    onProgress?.(1);
    return { blob: new Blob([out], { type: formats[to].mime }), filename: `${base}.${formats[to].ext}` };
  },
};

/* ================= reusable helpers (also used by Data view) ================= */
export async function mdToHtml(md) { return (await markedLib()).parse(md); }
export function htmlToText(html) { return blocksToText(htmlToBlocks(html)); }
export function htmlToMarkdown(html) { return blocksToMarkdown(htmlToBlocks(html)); }
export function textToHtml(txt) { return wrapHtml(blocksToHtmlBody(textToBlocks(txt)), 'Document'); }

async function toBlocks(from, text) {
  if (from === 'markdown') return mdToBlocks(text);
  if (from === 'html') return htmlToBlocks(text);
  return textToBlocks(text);
}

/* ---- inline stripping for plain output ---- */
function stripInline(s = '') {
  return s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/<[^>]+>/g, '')
    .trim();
}

/* ---- source → blocks ---- */
async function mdToBlocks(md) {
  const marked = await markedLib();
  const tokens = marked.lexer(md);
  const blocks = [];
  for (const t of tokens) {
    switch (t.type) {
      case 'heading': blocks.push({ type: 'h' + Math.min(t.depth, 3), text: stripInline(t.text) }); break;
      case 'paragraph': blocks.push({ type: 'p', text: stripInline(t.text) }); break;
      case 'code': blocks.push({ type: 'code', text: t.text }); break;
      case 'blockquote': blocks.push({ type: 'quote', text: stripInline(t.text || (t.tokens || []).map(x => x.text || '').join(' ')) }); break;
      case 'list': for (const it of t.items) blocks.push({ type: 'li', text: stripInline(it.text) }); break;
      case 'hr': blocks.push({ type: 'p', text: '———' }); break;
      case 'space': break;
      default: if (t.text) blocks.push({ type: 'p', text: stripInline(t.text) });
    }
  }
  return blocks.length ? blocks : [{ type: 'p', text: md }];
}
function htmlToBlocks(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = [];
  const walk = (node) => {
    for (const el of node.children) {
      const tag = el.tagName.toLowerCase();
      const txt = el.textContent.replace(/\s+/g, ' ').trim();
      if (/^h[1-6]$/.test(tag)) blocks.push({ type: 'h' + Math.min(+tag[1], 3), text: txt });
      else if (tag === 'p') { if (txt) blocks.push({ type: 'p', text: txt }); }
      else if (tag === 'pre') blocks.push({ type: 'code', text: el.textContent.replace(/\n$/, '') });
      else if (tag === 'blockquote') blocks.push({ type: 'quote', text: txt });
      else if (tag === 'ul' || tag === 'ol') el.querySelectorAll(':scope > li').forEach(li => blocks.push({ type: 'li', text: li.textContent.replace(/\s+/g, ' ').trim() }));
      else if (['div', 'section', 'article', 'main', 'header', 'footer', 'body'].includes(tag)) walk(el);
      else if (txt) blocks.push({ type: 'p', text: txt });
    }
  };
  walk(doc.body);
  if (!blocks.length) { const t = doc.body.textContent.trim(); if (t) blocks.push({ type: 'p', text: t }); }
  return blocks;
}
function textToBlocks(txt) {
  return txt.replace(/\r\n/g, '\n').split(/\n{2,}/).map(s => s.trim()).filter(Boolean).map(s => ({ type: 'p', text: s }));
}

/* ---- blocks → targets ---- */
function esc(s) { return String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])); }
function blocksToHtmlBody(blocks) {
  return blocks.map(b => {
    if (b.type === 'code') return `<pre><code>${esc(b.text)}</code></pre>`;
    if (b.type === 'li') return `<li>${esc(b.text)}</li>`;
    if (b.type === 'quote') return `<blockquote>${esc(b.text)}</blockquote>`;
    if (/^h[1-3]$/.test(b.type)) return `<${b.type}>${esc(b.text)}</${b.type}>`;
    return `<p>${esc(b.text)}</p>`;
  }).join('\n').replace(/(<li>.*<\/li>\n?)+/gs, m => `<ul>\n${m}</ul>`);
}
function blocksToMarkdown(blocks) {
  return blocks.map(b => {
    if (b.type === 'h1') return '# ' + b.text;
    if (b.type === 'h2') return '## ' + b.text;
    if (b.type === 'h3') return '### ' + b.text;
    if (b.type === 'li') return '- ' + b.text;
    if (b.type === 'code') return '```\n' + b.text + '\n```';
    if (b.type === 'quote') return '> ' + b.text;
    return b.text;
  }).join('\n\n');
}
function blocksToText(blocks) {
  return blocks.map(b => (b.type === 'li' ? '• ' + b.text : b.text)).join('\n\n');
}
function wrapHtml(body, title) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  body { font-family: -apple-system, "Segoe UI", Roboto, sans-serif; line-height: 1.6; max-width: 760px; margin: 40px auto; padding: 0 20px; color: #1a1a1a; }
  h1,h2,h3 { line-height: 1.25; margin: 1.4em 0 .5em; }
  pre { background: #f4f5f7; padding: 14px 16px; border-radius: 8px; overflow: auto; }
  code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .92em; }
  blockquote { border-left: 3px solid #d0d3da; margin: 1em 0; padding: .2em 1em; color: #555; }
  @media (prefers-color-scheme: dark) { body { background:#14161c; color:#e6e8ee; } pre { background:#1e222b; } blockquote{color:#aab; border-color:#333;} }
</style>
</head>
<body>
${body}
</body>
</html>`;
}

/* ---- PDF ---- */
async function blocksToPdf(blocks) {
  const { jsPDF } = await import(JSPDF);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 56;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const maxW = pageW - margin * 2;
  let y = margin;
  const ensure = (h) => { if (y + h > pageH - margin) { doc.addPage(); y = margin; } };

  for (const b of blocks) {
    let size = 11, style = 'normal', font = 'helvetica', gapBefore = 0, gapAfter = 7, indent = 0, prefix = '';
    if (b.type === 'h1') { size = 22; style = 'bold'; gapBefore = 12; gapAfter = 8; }
    else if (b.type === 'h2') { size = 17; style = 'bold'; gapBefore = 10; gapAfter = 6; }
    else if (b.type === 'h3') { size = 14; style = 'bold'; gapBefore = 8; gapAfter = 5; }
    else if (b.type === 'li') { indent = 16; prefix = '•  '; }
    else if (b.type === 'code') { font = 'courier'; size = 10; }
    else if (b.type === 'quote') { indent = 14; style = 'italic'; }

    y += gapBefore;
    doc.setFont(font, style); doc.setFontSize(size);
    const lines = doc.splitTextToSize(prefix + (b.text || '').replace(/\t/g, '  '), maxW - indent);
    const lh = size * 1.4;
    for (const line of lines) { ensure(lh); doc.text(line, margin + indent, y); y += lh; }
    y += gapAfter;
  }
  return doc.output('blob');
}
