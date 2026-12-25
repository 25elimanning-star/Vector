// COMPUTER WALLPAPER — a calm, always-on view of today, fed by the phone.
// Built to sit on the desktop all day: it only redraws when the minute changes or
// new data arrives, and it stops completely while hidden.
import { S, migrate, load } from './db.js';
import { today, addDays, fmtTime, toMin, nowHM, fmtDate, esc, diffDays } from './util.js';
import * as L from './logic.js';
import * as TD from './today.js';
import { weekDots } from './charts.js';
import { hIcon, ICON } from './ui.js';

const W = document.getElementById('w');
const id = location.hash.slice(1);
const KEY = 'vector-wall-cache';
const POLL = 3 * 60 * 1000; // ask GitHub every 3 minutes (a 304 "nothing new" costs nothing)
let etag = null, sentAt = null, prevDone = new Set(), lastKey = '', firstPaint = true;

// ---------- data ----------
function use(text) {
  const raw = JSON.parse(text);
  const data = migrate(raw);
  Object.assign(S, data);
  S.days = Object.fromEntries((data.days || []).map((d) => [d.date, d]));
  S.weeks = {};
  sentAt = raw.sentAt || sentAt;
}
async function pull() {
  if (id === 'local') { await load(); sentAt = new Date().toISOString(); return true; }
  if (!id) return false;
  try {
    const r = await fetch(`https://api.github.com/gists/${id}`, { headers: { Accept: 'application/vnd.github+json', ...(etag ? { 'If-None-Match': etag } : {}) }, cache: 'no-store' });
    if (r.status === 304) return false;
    if (!r.ok) return false;
    etag = r.headers.get('ETag');
    const g = await r.json();
    const f = g.files?.['vector.json'];
    if (!f) return false;
    const text = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
    use(text);
    try { localStorage.setItem(KEY, text); } catch (e) { /* full: fine */ }
    return true;
  } catch (e) { return false; }
}

// ---------- what matters right now ----------
function now() {
  const t = today(), m = toMin(nowHM());
  const late = m < 240; // 12am–4am still counts as last night
  const nd = late ? addDays(t, -1) : t;
  const lo = TD.lightsOut(nd);
  const rec = S.days[t] || { v: {} };
  const nrec = S.days[nd] || { v: {} };
  const wakeH = S.habits.find((h) => h.id === 'wake');
  const wakeBy = wakeH?.target ? L.effTarget(wakeH, t)?.value : null;
  if (lo && (late || m >= toMin(lo.bed) - 180)) {
    const bedM = toMin(lo.bed) < 720 ? toMin(lo.bed) + 1440 : toMin(lo.bed);
    const cur = late ? m + 1440 : m;
    const left = bedM - cur;
    if (nrec.v?.bedtime) return { k: 'night', big: 'GOODNIGHT', line: `In bed at ${fmtTime(nrec.v.bedtime)}. Phone down.`, tag: 'TONIGHT' };
    return { k: 'night', tag: 'TONIGHT', label: 'IN BED, LIGHTS OUT BY', big: fmtTime(lo.bed), left, pct: Math.max(0, Math.min(1, 1 - left / 180)),
      line: left > 0 ? `${left >= 60 ? `${Math.floor(left / 60)}h ` : ''}${left % 60} min left` : `${-left} min past. Go now.` };
  }
  if (!rec.v?.wake && wakeBy && m < toMin(wakeBy) + 240) return { k: 'morning', tag: 'THIS MORNING', label: 'WAKE UP BY', big: fmtTime(wakeBy), line: rec.why ? `Your reason: ${rec.why}` : 'Feet on the floor, then the list.' };
  const groups = TD.todayGroups(t);
  // after noon the morning is over: point at what can still be done today
  const next = [...(m < 720 ? groups.morning : []), ...groups.day, ...groups.night].find((x) => !x.done);
  return { k: 'day', tag: 'UP NEXT', label: next ? 'DO THIS NEXT' : 'ALL DONE', big: next ? next.what : 'PERFECT DAY', line: next ? [next.amt, next.sub].filter(Boolean).join(' · ') : 'Everything on the list is done.' };
}

const ring = (p, n, all) => {
  const r = 52, c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 120 120"><circle class="rt" cx="60" cy="60" r="${r}"/><circle class="rf" cx="60" cy="60" r="${r}" style="--c:${c};--o:${c * (1 - p)}"/></svg>
    <div class="rn"><b>${n}</b><span>of ${all}</span></div>`;
};

function view() {
  const t = today();
  const N = now();
  const g = TD.todayGroups(t);
  const all = [...g.morning, ...g.day, ...g.night];
  const done = all.filter((x) => x.done);
  const si = L.seasonInfo();
  const fresh = new Set(done.map((x) => x.what));
  const newly = firstPaint ? new Set() : new Set([...fresh].filter((x) => !prevDone.has(x)));
  prevDone = fresh;
  let k = 0;
  const col = (title, xs) => (xs.length ? `<div class="col"><h3>${title}<span>${xs.filter((x) => x.done).length}/${xs.length}</span></h3>${xs.map((x) => `
      <div class="row ${x.done ? 'done' : ''} ${newly.has(x.what) ? 'just' : ''}" style="--k:${k++}"><i class="bx">${ICON.tick}</i><span class="w">${esc(x.what)}${x.showSub && !x.done ? `<small>${esc(x.sub)}</small>` : ''}${x.amt && !x.done ? ` <span class="a">${esc(x.amt)}</span>` : ''}</span></div>`).join('')}</div>` : '');
  const habits = L.targeted().filter((h) => h.type !== 'text').sort(L.byImpact).slice(0, 6);
  const cu = TD.catchUp(t).slice(0, 1);
  const rp = TD.runPlan(t);
  const ago = sentAt ? Math.round((Date.now() - new Date(sentAt)) / 60000) : null;
  const [hh, mm] = nowHM().split(':').map(Number);
  const clock = `${hh % 12 || 12}:${String(mm).padStart(2, '0')}`;

  return `
  <header class="top s" style="--s:0">
    <div class="clock"><span class="t">${clock.split('').map((c, i) => `<span class="dg" style="--j:${i}">${c}</span>`).join('')}</span><span class="ap">${hh < 12 ? 'AM' : 'PM'}</span></div>
    <div class="date">${fmtDate(t).toUpperCase()}<span>${si.warm ? 'WARM-UP' : 'SEASON'} · DAY ${si.dayN} OF ${si.len}</span><i class="yr"><i style="--p:${si.pct}"></i></i></div>
  </header>

  <div class="body"><div class="main">
  <section class="hero ${N.k} s" style="--s:1">
    <div class="h-l"><span class="tag">${N.tag}</span>${N.label ? `<div class="lab">${N.label}</div>` : ''}<div class="big">${esc(N.big)}</div><div class="line">${esc(N.line || '')}</div>
      ${N.pct != null ? `<div class="cd"><i style="--p:${N.pct}"></i></div>` : ''}</div>
  </section>

  <section class="list s" style="--s:2"><div class="lh"><h3>TODAY'S LIST</h3><div class="h-r">${ring(all.length ? done.length / all.length : 0, done.length, all.length)}</div></div><div class="cols">${col('MORNING', g.morning)}${col('DURING THE DAY', g.day)}${col('TONIGHT', g.night)}</div></section>
  </div>

  <aside class="rail">
    <div class="card wk s" style="--s:3"><h3>LAST 7 DAYS</h3>${habits.map((h) => `<div class="hr"><span class="hn">${hIcon(h.icon)}${esc(L.nameOf(h))}</span>${weekDots(h)}</div>`).join('')}</div>
      ${rp && !rp.finished ? `<div class="card run s" style="--s:4"><h3>5K PLAN<span>STEP ${rp.idx + 1} OF ${rp.n}</span></h3><p>${esc(rp.step.text)}</p><div class="steps">${Array.from({ length: rp.n }, (_, i) => `<i class="${i < rp.idx ? 'on' : i === rp.idx ? 'cur' : ''}" style="--k:${i}"></i>`).join('')}</div><small>${rp.isDay ? (rp.doneToday ? 'Today\'s run: done.' : 'Today is a run day.') : 'Next run: ' + nextRun()}</small></div>` : ''}
      ${cu.length ? `<div class="card cu s" style="--s:5"><h3>GET BACK ON TRACK</h3>${cu.map((x) => `<div class="cux"><b>${esc(x.what)}</b><p>${x.plan}</p></div>`).join('')}</div>` : `<div class="card ok s" style="--s:5"><h3>ON TRACK</h3><p>Nothing to make up. Keep the chain going.</p></div>`}
  </aside></div>

  <footer class="foot s" style="--s:6">${S.identity?.[0]?.text ? `<span class="me">${esc(S.identity[0].text)}</span>` : '<span></span>'}<span class="sy">${id === 'local' ? 'THIS COMPUTER' : ago == null ? 'WAITING FOR YOUR PHONE' : `SYNCED ${ago < 1 ? 'JUST NOW' : ago < 60 ? ago + ' MIN AGO' : Math.round(ago / 60) + ' H AGO'}`}</span></footer>`;
}
const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function nextRun() {
  const days = TD.runDays();
  for (let i = 1; i <= 7; i++) { const d = new Date(); d.setDate(d.getDate() + i); if (days.includes(d.getDay())) return i === 1 ? 'tomorrow' : DN[d.getDay()]; }
  return '';
}

function theme() {
  const m = S.settings?.theme || 'auto', h = new Date().getHours();
  document.documentElement.classList.toggle('dark', m === 'dark' || (m === 'auto' && (h >= 21 || h < 6)));
}

// ---------- drawing ----------
/** full redraw with the entrance animation (new data, or a new hour) */
function paint(animate) {
  theme();
  W.className = animate ? 'go' : 'still';
  W.innerHTML = view();
  firstPaint = false;
}
/** minute tick: only the clock rolls, nothing else moves */
function tick() {
  const key = `${today()}|${new Date().getHours()}|${now().k}`;
  if (key !== lastKey) { lastKey = key; paint(true); return; }
  const old = W.querySelector('.clock .t');
  const tmp = document.createElement('div'); tmp.innerHTML = view();
  const nt = tmp.querySelector('.clock .t');
  if (old && nt) {
    [...nt.children].forEach((d, i) => { if (old.children[i]?.textContent !== d.textContent) d.classList.add('roll'); });
    old.replaceWith(nt);
  }
  // countdown + sync label + ring stay current without replaying everything
  for (const sel of ['.hero .line', '.hero .cd', '.foot .sy']) { const a = W.querySelector(sel), b = tmp.querySelector(sel); if (a && b && a.outerHTML !== b.outerHTML) a.replaceWith(b); }
}

let minuteT = null, pollT = null;
function schedule() {
  clearTimeout(minuteT);
  const ms = 60000 - (Date.now() % 60000) + 50;
  minuteT = setTimeout(() => { if (!document.hidden && S.settings) tick(); schedule(); }, ms);
}
async function poll() {
  clearTimeout(pollT);
  if (!document.hidden && await pull()) { lastKey = ''; paint(!firstPaint || true); lastKey = `${today()}|${new Date().getHours()}|${now().k}`; }
  pollT = setTimeout(poll, POLL);
}

async function boot() {
  if (!id) { W.innerHTML = `<div class="setup"><h1>VECTOR WALLPAPER</h1><p>This link is missing your code. On your phone open VECTOR → System → Computer wallpaper and copy the full link.</p></div>`; return; }
  const cached = localStorage.getItem(KEY);
  if (cached && id !== 'local') { try { use(cached); paint(true); } catch (e) { /* ignore */ } }
  const got = await pull();
  if (got) paint(true);
  else if (!S.settings) { W.innerHTML = `<div class="setup"><h1>VECTOR</h1><p>Waiting for your phone. Open VECTOR on your phone once and it will show up here.</p></div>`; }
  lastKey = S.settings ? `${today()}|${new Date().getHours()}|${now().k}` : '';
  schedule();
  pollT = setTimeout(poll, POLL);
  // hidden (another app full screen, or the screen is locked): do nothing at all
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { poll(); if (S.settings) tick(); } });
}
boot();
