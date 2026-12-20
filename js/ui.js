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
      e.target.style.setProperty('--d', `${batch++ * 55}ms`);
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
      <div class="sheet-head"><span class="lbl">${esc(title)}</span><button class="x" data-close aria-label="Close">✕</button></div>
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
  upload: I('<path d="M12 15V3M7 8l5-5 5 5"/><path d="M4 20h16"/>'),
};
