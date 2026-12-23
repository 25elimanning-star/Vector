// App shell: boot sequence, tab bar, screen switching, backup, offline updates.
import { S, load, exportJSON, importJSON, markBackedUp, flush, saveMeta } from './db.js';
import * as Sync from './sync.js';
import * as home from './views/home.js';
import * as checkin from './views/checkin.js';
import * as trends from './views/trends.js';
import * as week from './views/week.js';
import * as settings from './views/settings.js';
import * as habit from './views/habit.js';
import { editHabit, openMilestone, editMilestone } from './views/sheets.js';
import { ICON, runCounts, toast, $, $$, reveal, splitText, inkOn } from './ui.js';
import { sfx, unlockAudio } from './sound.js';
import { today, parse, weekStart, addDays } from './util.js';
import * as L from './logic.js';

const VIEWS = { home, checkin, trends, week, settings, habit };
const TABS = [['home', 'HOME', ICON.home], ['checkin', 'CHECK-IN', ICON.check], ['trends', 'TRENDS', ICON.trends], ['week', 'WEEK', ICON.week], ['settings', 'SYSTEM', ICON.gear]];
const app = $('#app');
let current = 'home', params = {}, renderedDay = null, lastTab = 'home';
const calm = () => S.settings.motion === 'calm' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const ORDER = ['home', 'checkin', 'trends', 'week', 'settings'];
let morphId = null, lastPill = -1;

/** which way the page should move: tabs slide left/right, a habit page rises up and drops back */
function navDir(from, to) {
  if (to === 'habit') return 'up';
  if (from === 'habit') return 'down';
  return ORDER.indexOf(to) < ORDER.indexOf(from) ? 'back' : 'fwd';
}
/** the tapped habit row's icon + name morph into the habit page header */
function tagMorph(root, id) {
  const row = id && root.querySelector(`.hrow[data-id="${CSS.escape(id)}"]`);
  if (!row) return;
  const ico = row.querySelector('.ico'), nm = row.querySelector('.nm');
  if (ico) ico.style.viewTransitionName = 'hx-ico';
  if (nm) nm.style.viewTransitionName = 'hx-name';
}
function clearMorph() {
  $$('.hrow .ico, .hrow .nm').forEach((e) => { e.style.viewTransitionName = ''; });
}
/** one giant outlined numeral behind each page */
function bgText() {
  const si = L.seasonInfo();
  switch (current) {
    case 'home': return String(si.dayN).padStart(2, '0');
    case 'checkin': return new Date().getHours() < S.settings.morningEnds ? 'AM' : 'PM';
    case 'trends': return L.compound().value.toFixed(2);
    case 'week': return 'WK';
    case 'settings': return 'SYS';
    default: return '→';
  }
}

export const ctx = {
  go(name, p = {}, quiet = false) {
    const from = current;
    current = name; params = p;
    render({ quiet, keepScroll: quiet, nav: quiet || from === name ? null : navDir(from, name) });
  },
  refresh() { render({ quiet: true, keepScroll: true }); },
  openHabit: (id) => { morphId = id; tagMorph(app, id); ctx.go('habit', { id, back: current === 'habit' ? 'home' : current }); },
  editHabit: (id) => editHabit(ctx, id),
  openMilestone: (id) => openMilestone(ctx, id),
  editMilestone: (id) => editMilestone(ctx, id),
  exportData, importData,
};

function render({ quiet = false, keepScroll = false, nav = null } = {}) {
  const y = window.scrollY;
  const swap = () => {
    const v = VIEWS[current].render(ctx, params);
    params = {};
    const el = document.createElement('div');
    el.className = 'view' + (quiet ? ' quiet' : '');
    el.innerHTML = v.html;
    app.replaceChildren(el);
    v.mount(el);
    splitText(el);
    runCounts(el, quiet || calm());
    reveal(el, quiet || calm());
    if (nav === 'down') tagMorph(el, morphId);
    window.scrollTo(0, keepScroll ? y : 0);
    renderedDay = today();
    history.replaceState(null, '', `#${current}`);
    updateTabs();
    const bn = $('#bgnum'); if (bn) bn.textContent = bgText();
  };
  if (!nav || calm() || !document.startViewTransition) { swap(); clearMorph(); if (nav !== 'up') morphId = null; return; }
  document.documentElement.dataset.nav = nav;
  let t;
  try { t = document.startViewTransition(swap); } catch (e) { swap(); delete document.documentElement.dataset.nav; return; }
  t.finished.finally(() => { delete document.documentElement.dataset.nav; clearMorph(); if (nav === 'down') morphId = null; });
}

// ---------- tab bar ----------
function buildTabs() {
  const nav = $('#tabs');
  nav.innerHTML = `<span class="pill"></span>` + TABS.map(([k, l, ic]) => `<button data-tab="${k}" aria-label="${l}">${ic}<span>${l}</span></button>`).join('');
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    const k = b.dataset.tab;
    sfx.nav();
    if (k === current) { window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); return; }
    ctx.go(k);
  });
}
function updateTabs() {
  if (TABS.some(([k]) => k === current)) lastTab = current;
  const i = TABS.findIndex(([k]) => k === lastTab);
  const pill = $('#tabs .pill');
  pill.style.setProperty('--t', i);
  if (lastPill !== -1 && lastPill !== i && !calm()) { pill.classList.remove('jump'); void pill.offsetWidth; pill.classList.add('jump'); }
  lastPill = i;
  $$('#tabs [data-tab]').forEach((b) => {
    b.classList.toggle('on', b.dataset.tab === lastTab);
    b.querySelector('.badge')?.remove();
  });
  // badges: check-in not locked for this part of day, weekly review due
  const t = today(), rec = S.days[t];
  const slot = new Date().getHours() < S.settings.morningEnds ? 'mDone' : 'nDone';
  if (!rec?.[slot]) $('#tabs [data-tab="checkin"]').insertAdjacentHTML('beforeend', '<i class="badge"></i>');
  const dow = parse(t).getDay();
  const wk = dow === 0 ? weekStart(t) : dow === 1 ? weekStart(addDays(t, -1)) : null;
  if (wk && !S.weeks[wk]?.saved) $('#tabs [data-tab="week"]').insertAdjacentHTML('beforeend', '<i class="badge"></i>');
}

// ---------- backup ----------
async function exportData() {
  const name = `vector-backup-${today()}.json`;
  const file = new File([exportJSON()], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: name });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    await markBackedUp();
    sfx.check(); toast('Backup saved');
    ctx.refresh();
  } catch (e) {
    if (e.name !== 'AbortError') toast(`Backup failed: ${e.message}`, 4000);
  }
}

async function importData(file) {
  const text = await file.text();
  if (!confirm('Replace ALL data on this phone with this backup file?')) return;
  try {
    await importJSON(text);
    applySettings();
    sfx.complete(); toast('Backup restored');
    ctx.go('home');
  } catch (e) { toast(e.message, 4500); }
}

// ---------- theme: white by day, black + red at night (bright screens at bedtime hurt sleep) ----------
export function applyTheme() {
  const m = S.settings.theme || 'auto', h = new Date().getHours();
  const dark = m === 'dark' || (m === 'auto' && (h >= 21 || h < 6));
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#000000' : '#ffffff');
}
setInterval(() => S.settings && applyTheme(), 60000);

// ---------- boot ----------
function applySettings() {
  document.documentElement.classList.toggle('calm', S.settings.motion === 'calm');
  document.documentElement.classList.toggle('big', !!S.settings.bigText);
  applyTheme();
  document.title = S.settings.appName;
}

async function bootSequence() {
  const boot = $('#boot');
  const first = S.settings.lastBootDay !== today();
  const log = $('.b-log', boot);
  if (first && !calm()) {
    const lines = [
      `LOADING ${L.tracked().length} HABITS`,
      `${L.seasonInfo().warm ? 'WARM-UP' : 'SEASON'} DAY ${L.seasonInfo().dayN}`,
      `1% CURVE ${L.compound().value.toFixed(2)}×`,
      'ALL SYSTEMS NOMINAL',
    ];
    for (const l of lines) { log.textContent = l; await new Promise((r) => setTimeout(r, 230)); }
    S.settings.lastBootDay = today(); saveMeta('settings');
  } else await new Promise((r) => setTimeout(r, 120));
  boot.classList.add('gone');
  setTimeout(() => boot.remove(), 600);
}

async function start() {
  try {
    await load();
    Sync.start();
  } catch (e) {
    $('.b-log').textContent = 'STORAGE ERROR — ' + e.message;
    return;
  }
  applySettings();
  buildTabs();
  inkOn(calm);
  // the big background numeral drifts slower than the page (parallax)
  let raf = null;
  window.addEventListener('scroll', () => {
    if (raf || calm()) return;
    raf = requestAnimationFrame(() => { raf = null; $('#bgnum')?.style.setProperty('--py', `${(-window.scrollY * 0.18).toFixed(1)}px`); });
  }, { passive: true });
  const hash = location.hash.slice(1);
  if (VIEWS[hash] && hash !== 'habit') current = hash;
  if (L.autoStartRamps(today())) await saveMeta('habits');
  render();
  bootSequence();

  document.addEventListener('touchstart', unlockAudio, { once: true, passive: true });
  document.addEventListener('click', unlockAudio, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush();
    else if (renderedDay !== today()) render(); // new day since last open
  });
  window.addEventListener('pagehide', flush);
  registerSW();
}

// ---------- offline + updates ----------
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (w) => {
      const bar = document.createElement('div');
      bar.className = 'banner cy';
      bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(var(--safe-b) + 92px);z-index:30;background:var(--ice);color:var(--bg)';
      bar.innerHTML = '<span>A new version is ready. Your data stays.</span><button class="btn sm">UPDATE</button>';
      bar.querySelector('button').onclick = () => w.postMessage('skip');
      document.body.appendChild(bar);
    };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
    setTimeout(() => reg.update().catch(() => {}), 3000);
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}

start();
