// Reusable UI pieces: rings, pace bars, sheets, toasts, count-up numbers, icons.
import { esc } from './util.js';
import { sfx } from './sound.js';
import { IMPACT_LABEL } from './defaults.js';

/** impact rank: 5 bars + label (KEYSTONE … MINOR) */
export const impactTag = (h) => {
  const n = Math.max(1, Math.min(5, Number(h.impact ?? 3)));
  return `<span class="imp i${n}">${[1, 2, 3, 4, 5].map((k) => `<i class="${k <= n ? 'on' : ''}"></i>`).join('')}<b>${IMPACT_LABEL[n]}</b></span>`;
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const STATUS_CLASS = { on: 'ok', ahead: 'ok', done: 'ok', slip: 'warn', behind: 'bad', cal: 'cal', new: 'cal', empty: 'cal' };
export const sc = (status) => STATUS_CLASS[status] || 'cal';

/** circular gauge. v: 0..1 */
export function ring(v, { size = 120, stroke = 8, cls = '', inner = '', ticks = true } = {}) {
  const r = 50 - stroke / 2 - 2;
  const val = Math.max(0, Math.min(1, v || 0));
  const tk = ticks ? Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2, R1 = 49.5, R2 = i % 5 ? 47.8 : 46.2;
    return `<line x1="${50 + R1 * Math.sin(a)}" y1="${50 - R1 * Math.cos(a)}" x2="${50 + R2 * Math.sin(a)}" y2="${50 - R2 * Math.cos(a)}"/>`;
  }).join('') : '';
  return `<div class="ring ${cls}" style="--size:${size}px">
    <svg viewBox="0 0 100 100"><g class="ticks">${tk}</g>
      <circle class="trk" cx="50" cy="50" r="${r}" stroke-width="${stroke}"/>
      <circle class="arc" cx="50" cy="50" r="${r}" stroke-width="${stroke}" pathLength="100" style="--to:${(100 - val * 100).toFixed(2)}"/>
      <circle class="spin" cx="50" cy="50" r="${r - stroke - 2}" pathLength="100"/>
    </svg><div class="ring-in">${inner}</div></div>`;
}

/** horizontal bar. fill 0..1, marker = expected pace 0..1 (optional) */
export function paceBar(fill, { marker = null, status = 'cal', thin = false, target = null } = {}) {
  const f = Math.max(0, Math.min(1, fill || 0));
  return `<div class="pbar ${sc(status)} ${thin ? 'thin' : ''}">
    <i class="fill" style="--w:${(f * 100).toFixed(1)}%"></i>
    ${target != null ? `<b class="tgt" style="--x:${(Math.min(1, target) * 100).toFixed(1)}%"></b>` : ''}
    ${marker != null ? `<b class="mark" style="--x:${(Math.min(1, marker) * 100).toFixed(1)}%"></b>` : ''}
  </div>`;
}

/** segmented day cells: states hit/miss/gap/pending/off/future */
export const cells = (list) => `<div class="cells">${list.map((c, i) => `<i class="c ${c.st}" style="--i:${i}" title="${c.date}"></i>`).join('')}</div>`;

/** number that counts up when shown */
export const count = (v, dp = 0, suffix = '') => `<span class="num" data-count="${v}" data-dp="${dp}" data-suf="${esc(suffix)}">${Number(v).toFixed(dp)}${esc(suffix)}</span>`;

/** numbers roll into place digit by digit, like an odometer */
const DIGITS = '0123456789'.split('').map((d) => `<i>${d}</i>`).join('');
export function runCounts(root, calm) {
  $$('[data-count]', root).forEach((el) => {
    const to = parseFloat(el.dataset.count), dp = +el.dataset.dp || 0, suf = el.dataset.suf || '';
    const str = isNaN(to) ? String(el.dataset.count) : to.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }) + suf;
    if (calm || isNaN(to)) { el.textContent = str; return; }
    let k = 0;
    el.setAttribute('aria-label', str);
    el.innerHTML = [...str].map((c) => (/\d/.test(c) ? `<span class="od" aria-hidden="true"><span style="--n:${c};--k:${k++}">${DIGITS}</span></span>` : `<span aria-hidden="true">${esc(c)}</span>`)).join('');
  });
}

/** cards wipe in as they scroll into view; a batch that appears together staggers */
export function reveal(root, quiet) {
  const els = $$('.enter, h2.sec, .brand', root);
  if (quiet || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('rv', 'now')); return; }
  let batch = 0, reset = null;
  const io = new IntersectionObserver((ents) => {
    ents.filter((e) => e.isIntersecting).forEach((e) => {
      e.target.style.setProperty('--d', `${Math.min(batch++, 9) * 75}ms`);
      e.target.classList.add('rv');
      io.unobserve(e.target);
    });
    clearTimeout(reset); reset = setTimeout(() => { batch = 0; }, 140);
  }, { rootMargin: '0px 0px -4% 0px' });
  els.forEach((e) => io.observe(e));
}

/** headlines rise in letter by letter */
export function splitText(root) {
  $$('h2.sec, .brand', root).forEach((el) => {
    [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).forEach((n) => {
      const w = document.createElement('span');
      w.className = 'sec-t';
      w.innerHTML = [...n.textContent].map((c, i) => `<span class="ch" style="--c:${i}">${esc(c)}</span>`).join('');
      n.replaceWith(w);
    });
  });
}

/** a ripple of ink from wherever you press */
const INK = '.btn,.toggle,.list-tg button,.counts button,.chipset button,.cl-item,.hrow,.panel.tap,.seg button';
export function inkOn(isCalm) {
  document.addEventListener('pointerdown', (e) => {
    if (isCalm()) return;
    const t = e.target.closest(INK); if (!t) return;
    const r = t.getBoundingClientRect();
    const dot = document.createElement('span');
    dot.className = 'ink';
    dot.style.left = `${e.clientX - r.left}px`; dot.style.top = `${e.clientY - r.top}px`;
    t.appendChild(dot);
    setTimeout(() => dot.parentNode && dot.parentNode.removeChild(dot), 600);
  }, { passive: true });
}

// ---------- toast ----------
export function toast(msg, ms = 2200) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="tdot"></span>${esc(msg)}`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 400); }, ms);
}

// ---------- bottom sheet ----------
let sheetStack = [];
export function sheet(html, { onMount, onClose, title = '' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-bg" data-close></div>
    <div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-grab"></div>
      <div class="sheet-head"><span class="lbl">${esc(title)}</span><button class="x" data-close aria-label="Close">${ICON.x || "×"}</button></div>
      <div class="sheet-body">${html}</div>
    </div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('noscroll');
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('in')));
  const close = () => {
    wrap.classList.remove('in');
    sheetStack = sheetStack.filter((s) => s !== api);
    if (!sheetStack.length) document.body.classList.remove('noscroll');
    setTimeout(() => wrap.remove(), 380);
    onClose?.();
  };
  wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) { sfx.tap(); close(); } });
  // swipe down on the handle/header to close
  const sh = $('.sheet', wrap);
  let y0 = null;
  sh.addEventListener('touchstart', (e) => { if (e.target.closest('.sheet-grab,.sheet-head')) y0 = e.touches[0].clientY; }, { passive: true });
  sh.addEventListener('touchmove', (e) => { if (y0 != null) { const dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transform = `translateY(${dy}px)`; } }, { passive: true });
  sh.addEventListener('touchend', (e) => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; sh.style.transform = ''; if (dy > 90) close(); });
  const api = { el: $('.sheet-body', wrap), close, set: (h) => { $('.sheet-body', wrap).innerHTML = h; onMount?.(api); } };
  sheetStack.push(api);
  onMount?.(api);
  return api;
}

// ---------- full-screen celebration ----------
export function celebrate(title, sub = '', big = '') {
  const el = document.createElement('div');
  el.className = 'celebrate';
  el.innerHTML = `<div class="cel-rings"><i></i><i></i><i></i><i></i></div>
    <div class="cel-core">${big ? `<div class="cel-big">${big}</div>` : '<div class="cel-check"><svg viewBox="0 0 52 52"><path d="M14 27 l8 8 l17 -18" pathLength="1"/></svg></div>'}
    <div class="cel-title">${esc(title)}</div><div class="cel-sub">${esc(sub)}</div></div>
    <div class="cel-sparks">${Array.from({ length: 22 }, (_, i) => `<b style="--a:${(i / 22) * 360}deg;--d:${110 + (i % 4) * 38}px;--t:${0.5 + (i % 5) * 0.12}s"></b>`).join('')}</div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  return new Promise((res) => {
    const done = () => { el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, 450); };
    const t = setTimeout(done, 2100);
    el.addEventListener('click', () => { clearTimeout(t); done(); }, { once: true });
  });
}

/** little burst at an element (used when locking in a check) */
export function burst(target) {
  const r = target.getBoundingClientRect();
  const b = document.createElement('div');
  b.className = 'burst';
  b.style.left = `${r.left + r.width / 2}px`;
  b.style.top = `${r.top + r.height / 2}px`;
  b.innerHTML = '<i></i>' + Array.from({ length: 8 }, (_, i) => `<b style="--a:${i * 45}deg"></b>`).join('');
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 700);
}

// ---------- icons (stroke SVG) ----------
const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICON = {
  home: I('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>'),
  check: I('<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 12.5l3 3 5.5-6"/>'),
  trends: I('<path d="M3 20h18"/><path d="M4 16l5-6 4 3 7-8"/><circle cx="20" cy="5" r="1.4"/>'),
  week: I('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14.5h3"/>'),
  gear: I('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
  eye: I('<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeoff: I('<path d="M3 3l18 18"/><path d="M10.6 5.6A10 10 0 0 1 12 5.5c6.5 0 10 6.5 10 6.5a17 17 0 0 1-3.2 4"/><path d="M6.6 6.6C3.7 8.4 2 12 2 12s3.5 6.5 10 6.5a9.6 9.6 0 0 0 5.4-1.6"/>'),
  sound: I('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  mute: I('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  dice: I('<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r=".9" fill="currentColor"/><circle cx="15" cy="15" r=".9" fill="currentColor"/><circle cx="15" cy="9" r=".9" fill="currentColor"/><circle cx="9" cy="15" r=".9" fill="currentColor"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  tick: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  up: I('<path d="M6 14l6-6 6 6"/>'),
  down: I('<path d="M6 10l6 6 6-6"/>'),
  left: I('<path d="M14 6l-6 6 6 6"/>'),
  right: I('<path d="M10 6l6 6-6 6"/>'),
  bolt: I('<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'),
  flame: I('<path d="M12 21.5c-4 0-6.5-2.7-6.5-6.2 0-4.3 4-6 4-10.3 2.6 1.5 4.3 4 4.3 6.3 1-.5 1.7-1.6 2-2.8 1.6 1.5 2.7 4 2.7 6.6 0 3.6-2.6 6.4-6.5 6.4z"/>'),
  target: I('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>'),
  trash: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  download: I('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>'),
  x: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  upload: I('<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 20h16"/>'),
};

// ---------- habit icons: one drawn line set, no emoji ----------
// A habit's `icon` holds one of these keys. Old symbols from earlier versions map over (SYM).
const J = (d) => `<svg class="hi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const HICON = {
  sun: J('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  moon: J('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  bed: J('<path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11.5" r="1.8"/>'),
  alarm: J('<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 2M4 4.5l3-2M20 4.5l-3-2"/>'),
  list: J('<path d="M10 6.5h10M10 12h10M10 17.5h10"/><path d="M3.5 6.5l1.5 1.5 2.5-3M3.5 12l1.5 1.5 2.5-3M4 17.5h2.5"/>'),
  bolt: J('<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'),
  run: J('<circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="5.5" r="2"/><path d="M8 18.5h6.5a3 3 0 0 0 0-6h-5a3 3 0 0 1 0-6H16"/>'),
  shoe: J('<path d="M3 16.5V9l4 1 2.5-3.5 2.5 1.5-1.5 2.5L21 14v2.5z"/><path d="M3 19.5h18"/>'),
  lift: J('<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11"/>'),
  pan: J('<circle cx="10" cy="13.5" r="6.5"/><path d="M15 9l6-6"/>'),
  phone: J('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
  lock: J('<rect x="5" y="10.5" width="14" height="10.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  pulse: J('<path d="M2.5 12h4.5l2.5-6.5 4 13 2.5-6.5h5.5"/>'),
  pen: J('<path d="M4 20l1.2-4.2L16 5l3 3L8.2 18.8z"/><path d="M14 7l3 3"/>'),
  timer: J('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M10 2.5h4"/>'),
  stretch: J('<path d="M3 16c3-7 6 7 9 0s6 7 9 0"/>'),
  chat: J('<path d="M4 5h16v11H10l-6 4.5z"/>'),
  spark: J('<path d="M12 3v5M12 16v5M3 12h5M16 12h5"/><path d="M12 9.5l1 1.5 1.5 1-1.5 1-1 1.5-1-1.5-1.5-1 1.5-1z"/>'),
  build: J('<path d="M4 20v-5M10 20v-9M16 20V6M3 20h18"/>'),
  flip: J('<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 3.5v4h-4"/>'),
  flag: J('<path d="M5 21.5V3.5M5 4h12l-2.5 4.5L17 13H5"/>'),
  book: J('<path d="M12 6.5c-2-2-5-2-8-1.5v13c3-.5 6-.5 8 1.5 2-2 5-2 8-1.5v-13c-3-.5-6-.5-8 1.5zM12 6.5v13"/>'),
  drop: J('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  heart: J('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10C19.5 15.4 12 20 12 20z"/>'),
  target: J('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
  money: J('<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>'),
  up: J('<path d="M12 20V5M6 11l6-6 6 6"/>'),
  down: J('<path d="M12 4v15M6 13l6 6 6-6"/>'),
  star: J('<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8 6.6 19.7l1.1-6.1-4.5-4.2 6.1-.8z"/>'),
  dot: J('<circle cx="12" cy="12" r="3.5"/>'),
  person: J('<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6"/>'),
  warn: J('<path d="M12 3.5l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5v.5"/>'),
  save: J('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>'),
  clock: J('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  x: J('<path d="M6 6l12 12M18 6L6 18"/>'),
};
const SYM = { '☀': 'sun', '☾': 'moon', '◎': 'list', '⚡': 'bolt', '➶': 'run', '⬡': 'run', '◈': 'pan', '▣': 'phone', '◆': 'lock', '◐': 'bed',
  '◉': 'pulse', '✎': 'pen', '◷': 'timer', '∿': 'stretch', '✆': 'chat', '✦': 'spark', '▲': 'build', '↻': 'flip', '◇': 'flag', '⬆': 'up', '▼': 'down', '•': 'dot' };
export const iconKey = (k) => (HICON[k] ? k : SYM[k] || 'dot');
/** the SVG for a habit, milestone or any icon key */
export const hIcon = (x) => HICON[iconKey(typeof x === 'string' ? x : x?.icon)];

/** a grid of icons to pick from; the chosen key lives in a hidden input name="icon" */
const PICKABLE = ['sun', 'moon', 'bed', 'alarm', 'list', 'run', 'shoe', 'lift', 'bolt', 'stretch', 'pan', 'drop', 'phone', 'lock', 'book', 'pen', 'chat', 'heart', 'person', 'build', 'money', 'spark', 'flip', 'flag', 'star', 'target', 'timer', 'pulse'];
export function iconPicker(cur) {
  const k = iconKey(cur);
  return `<div class="ico-pick"><input type="hidden" name="icon" value="${k}">${PICKABLE.map((p) => `<button type="button" class="ip ${p === k ? 'on' : ''}" data-ico="${p}" aria-label="${p}">${HICON[p]}</button>`).join('')}</div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ico]'); if (!b) return;
  const wrap = b.closest('.ico-pick'); if (!wrap) return;
  wrap.querySelector('input').value = b.dataset.ico;
  wrap.querySelectorAll('.ip').forEach((x) => x.classList.toggle('on', x === b));
});
