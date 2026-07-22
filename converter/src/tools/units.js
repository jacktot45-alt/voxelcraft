// units.js — unit converter across common categories.
import { $, $$, el } from '../ui.js';

// Each unit maps to a base factor (value_in_base = value * factor). Temperature is special-cased.
const CATS = {
  Length: { base: 'm', units: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344, nmi: 1852 } },
  Mass:   { base: 'kg', units: { mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.0283495, lb: 0.453592, st: 6.35029 } },
  Temperature: { base: 'C', units: { '°C': 'C', '°F': 'F', K: 'K' }, special: true },
  Area:   { base: 'm²', units: { 'mm²': 1e-6, 'cm²': 1e-4, 'm²': 1, 'km²': 1e6, ha: 1e4, 'in²': 0.00064516, 'ft²': 0.092903, ac: 4046.86 } },
  Volume: { base: 'L', units: { ml: 0.001, L: 1, 'm³': 1000, tsp: 0.00492892, tbsp: 0.0147868, cup: 0.236588, 'fl oz': 0.0295735, pt: 0.473176, qt: 0.946353, gal: 3.78541 } },
  Speed:  { base: 'm/s', units: { 'm/s': 1, 'km/h': 0.277778, mph: 0.44704, 'ft/s': 0.3048, kn: 0.514444 } },
  Data:   { base: 'B', units: { b: 0.125, B: 1, KB: 1e3, KiB: 1024, MB: 1e6, MiB: 1048576, GB: 1e9, GiB: 1073741824, TB: 1e12 } },
  Time:   { base: 's', units: { ms: 0.001, s: 1, min: 60, h: 3600, d: 86400, wk: 604800, yr: 31557600 } },
};

export function initUnits() {
  const catsEl = $('#unitCats');
  const fromSel = $('#unitFrom'), toSel = $('#unitTo'), valEl = $('#unitValue'), out = $('#unitResult');
  let current = 'Length';

  const names = Object.keys(CATS);
  catsEl.innerHTML = '';
  names.forEach(name => {
    const b = el('button', { class: 'unit-cat' + (name === current ? ' is-active' : ''), 'data-cat': name }, name);
    b.onclick = () => { current = name; $$('.unit-cat', catsEl).forEach(x => x.classList.toggle('is-active', x === b)); fillUnits(); };
    catsEl.append(b);
  });

  function fillUnits() {
    const units = Object.keys(CATS[current].units);
    for (const sel of [fromSel, toSel]) {
      sel.innerHTML = '';
      units.forEach(u => sel.append(el('option', { value: u }, u)));
    }
    fromSel.selectedIndex = 0;
    toSel.selectedIndex = Math.min(1, units.length - 1);
    calc();
  }
  function calc() {
    const v = parseFloat(valEl.value);
    if (!isFinite(v)) { out.textContent = '—'; return; }
    const res = convert(current, v, fromSel.value, toSel.value);
    out.innerHTML = `${trim(v)} ${escape(fromSel.value)} = <b>${trim(res)} ${escape(toSel.value)}</b>`;
  }
  [fromSel, toSel].forEach(s => s.addEventListener('change', calc));
  valEl.addEventListener('input', calc);
  fillUnits();
}

function convert(cat, value, from, to) {
  const c = CATS[cat];
  if (c.special) return tempConvert(value, c.units[from], c.units[to]);
  return value * c.units[from] / c.units[to];
}
function tempConvert(v, from, to) {
  let celsius = from === 'C' ? v : from === 'F' ? (v - 32) * 5 / 9 : v - 273.15;
  return to === 'C' ? celsius : to === 'F' ? celsius * 9 / 5 + 32 : celsius + 273.15;
}
function trim(n) {
  if (!isFinite(n)) return '∞';
  const r = Math.round(n * 1e6) / 1e6;
  return Math.abs(r) >= 1e15 || (Math.abs(r) < 1e-4 && r !== 0) ? r.toExponential(4) : String(r);
}
function escape(s) { return String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])); }
