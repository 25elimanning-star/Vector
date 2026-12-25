// MORNING + TONIGHT — the simple, one-question-at-a-time wake-up flow.
// Data it writes:
//   day(yesterday).v.bedtime  = when you got in bed (the I'M GOING TO SLEEP button)
//   day(yesterday).asleep     = when you actually fell asleep (sleep hours use this)
//   day(today).v.wake         = when you woke up
//   day(today).up             = when you got out of bed
//   day(today).why            = reason to get up (set this morning)
//   day(night).tmr            = reason for TOMORROW (set the night before)
import { S, day, saveDay, saveMeta } from './db.js';
import { today, addDays, esc, nowHM, fmtTime, toMin, fromMin, fmtDur } from './util.js';
import * as L from './logic.js';
import { ICON, burst, celebrate, toast } from './ui.js';
import { sfx } from './sound.js';
import { lightsOut } from './today.js';

const DEFAULT_REASONS = ['Class', 'Gym / pull-ups', 'Work on my business', 'Sunlight + breakfast', 'Beat yesterday\'s wake time'];
export const reasons = () => S.settings.reasons || DEFAULT_REASONS;

/** the "night" a moment belongs to: 12am–4am still counts as last night */
export const nightDate = () => (new Date().getHours() < 4 ? addDays(today(), -1) : today());
export const isLateNight = () => new Date().getHours() < 4;

const wakeHabit = () => S.habits.find((h) => h.id === 'wake' && L.LIVE.includes(h.status));
const routHabit = () => S.habits.find((h) => h.id === 'routine' && L.LIVE.includes(h.status));
const lagMin = (wake, up) => { const a = toMin(wake), b = toMin(up); if (a == null || b == null) return null; const d = b - a; return d >= 0 && d < 600 ? d : null; };
const dur = (m) => (m < 60 ? `${m} min` : fmtDur(m));
const reasonToday = (t) => S.days[t]?.why || S.days[addDays(t, -1)]?.tmr || '';

/** average minutes from waking to getting up, last 7 logged days (not today) */
function avgLag(t) {
  const xs = [];
  for (let k = 1; k <= 14 && xs.length < 7; k++) { const r = S.days[addDays(t, -k)]; const l = r && lagMin(r.v?.wake, r.up); if (l != null) xs.push(l); }
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
}

const reasonPicker = (cur, act) => `
  <div class="why-chips">${reasons().map((r) => `<button class="chip-btn ${cur === r ? 'on' : ''}" data-act="${act}" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div>
`;

const step = (n, state, title, body, value = '') => `
  <div class="mstep ${state}">
    <div class="ms-h"><span class="ms-n" aria-hidden="true">${state === 'done' ? ICON.tick : n}</span><span class="ms-t">${title}</span>${value ? `<span class="ms-v">${value}</span>` : ''}</div>
    ${body ? `<div class="ms-b">${body}</div>` : ''}
  </div>`;

/** the morning card: reason → awake → out of bed → fell asleep → first things */
export function morningCard(t) {
  const rec = S.days[t], y = S.days[addDays(t, -1)];
  const w = wakeHabit(), rt = routHabit();
  const wake = rec?.v?.wake, up = rec?.up, inBedAt = y?.v?.bedtime, bed = y?.asleep;
  const why = reasonToday(t);
  const pi = w ? L.pathInfo(w) : { state: 'none' };
  const goal = w && (pi.state === 'active' ? pi.today : w.target);
  const items = rt?.items || [];
  const done = (rt && rec?.v?.routine) || [];
  const allDone = items.length && items.every((it) => done.includes(it.id));
  const lag = lagMin(wake, up);
  const nowM = toMin(nowHM());

  // what's the current question?
  const cur = !wake ? 'wake' : !up ? 'up' : !bed ? 'bed' : !allDone ? 'first' : 'done';
  const st = (k, isDone) => (isDone ? 'done' : cur === k ? 'now' : 'later');

  const whyBlock = why && !L.ui.whyPick
    ? `<div class="why-big" data-act="why-change"><span class="lbl">YOU'RE GETTING UP FOR</span><p>${esc(why)}</p><span class="why-edit">change</span></div>`
    : `<div class="why-big empty"><span class="lbl">WHY ARE YOU GETTING UP TODAY?</span><p class="hint">Pick one. A reason makes getting up way easier.</p>${reasonPicker(why, 'why-set')}</div>`;

  const wakeBody = cur === 'wake' ? `
    <button class="big-btn" data-act="m-wake-now">I'M AWAKE · ${esc(fmtTime(nowHM()))}</button>
    <p class="hint">Woke up earlier? Tap the time:</p>
    <div class="quick">${[120, 90, 60, 45, 30, 15].map((m) => Math.floor((nowM - m) / 5) * 5).filter((m) => m >= 0).map((m) => `<button class="chip-btn" data-act="m-wake-at" data-v="${fromMin(m)}">${esc(fmtTime(fromMin(m)))}</button>`).join('')}</div>
    <div class="or-row"><span>other time</span><input class="field time" type="time" data-mt="wake" value="${nowHM()}" aria-label="Time you woke up"><button class="btn pri" data-act="m-save">SAVE</button></div>
    ${goal ? `<p class="hint">Today's goal: up by <b>${esc(L.stepText(w, goal))}</b></p>` : ''}` : '';

  const inBed = wake && !up ? Math.max(0, nowM - toMin(wake)) : 0;
  const upBody = cur === 'up' ? `
    ${inBed >= 1 ? `<p class="lag-live">Awake for <b>${dur(inBed)}</b>. ${why ? `Remember: <i>${esc(why)}</i>.` : 'Feet on the floor.'}</p>` : ''}
    <button class="big-btn" data-act="m-up-now">I'M OUT OF BED</button>
    ${inBed >= 15 ? `<p class="hint">Got up earlier? Tap the time:</p><div class="quick">${[0, 15, 30, 60, 90, 120].filter((m) => m < inBed).map((m) => `<button class="chip-btn" data-act="m-up-after" data-m="${m}">${esc(fmtTime(fromMin(toMin(wake) + m)))}</button>`).join('')}</div>` : ''}` : '';

  const bedOpts = inBedAt ? [0, 15, 30, 60, 120, 180].map((m) => fromMin((toMin(inBedAt) + m) % 1440)) : ['23:00', '00:00', '01:00', '02:00', '03:00'];
  const bedBody = cur === 'bed' ? `
    ${inBedAt ? `<p class="hint" style="margin-top:0">You got in bed at <b>${esc(fmtTime(inBedAt))}</b>. When did you actually fall asleep?</p>` : ''}
    <div class="quick">${bedOpts.map((v, i) => `<button class="chip-btn" data-act="m-bed" data-v="${v}">${inBedAt && i === 0 ? 'Right away' : fmtTime(v)}</button>`).join('')}</div>
    <div class="or-row"><span>other time</span><input class="field time" type="time" data-mt="bed" value="${inBedAt || '00:00'}" aria-label="Time you fell asleep"><button class="btn pri" data-act="m-save">SAVE</button></div>` : '';

  const firstBody = (cur === 'first' || cur === 'done') && items.length ? `
    <div class="cl-list">${items.map((it, k) => `<button class="cl-item ${done.includes(it.id) ? 'on' : ''}" data-act="cl-toggle" data-item="${it.id}"><span class="bx">${ICON.check}</span><span>${esc(it.text)}</span>${k === 0 && !done.includes(it.id) ? '<span class="first-tag">FIRST</span>' : ''}</button>`).join('')}</div>
    <button class="linkish" data-act="edit-routine">Change this list</button>` : '';

  const avg = avgLag(t);
  const onset = inBedAt && bed ? ((toMin(bed) - toMin(inBedAt) + 1440) % 1440) : null;
  const sleepH = w ? L.sleepHours(S.habits.find((h) => h.id === 'sleep') || { id: 'sleep' }, t) : null;
  const summary = cur === 'done' ? `<div class="m-sum">
      <div><b>${sleepH != null ? fmtDur(Math.round(sleepH * 60)) : '--'}</b><span>slept</span></div>
      <div><b>${onset != null ? dur(onset) : '--'}</b><span>to fall asleep</span></div>
      <div><b>${esc(fmtTime(wake))}</b><span>woke up</span></div>
      <div><b>${lag != null ? dur(lag) : '--'}</b><span>to get up</span></div></div>
      ${onset != null && onset > 30 ? `<p class="hint center">${dur(onset)} to fall asleep is long. Tonight: if you're not asleep in 20 min, get up, keep lights dim, no phone, and go back when you're sleepy.</p>` : ''}
      ${avg != null && lag != null ? `<p class="hint center">${lag <= avg ? `Faster than your usual ${dur(avg)}. Nice.` : `Your usual is ${dur(avg)}. Tomorrow, beat it.`}</p>` : ''}` : '';

  return `<section class="panel morning enter" aria-label="Morning">
    <div class="between"><h3 class="card-h">${cur === 'done' ? 'MORNING DONE' : 'GOOD MORNING'}</h3><span class="lbl">${['wake', 'up', 'bed', 'first'].filter((k) => k !== cur && (k === 'wake' ? wake : k === 'up' ? up : k === 'bed' ? bed : allDone)).length}/4</span></div>
    ${cur === 'done' ? summary : whyBlock}
    ${cur === 'done' ? '' : `<div class="msteps">
      ${step(1, st('wake', !!wake), 'Wake up', wakeBody, wake ? `<button class="val-btn" data-act="m-clear" data-k="wake">${esc(fmtTime(wake))}</button>` : '')}
      ${step(2, st('up', !!up), 'Get out of bed', upBody, up ? `<button class="val-btn" data-act="m-clear" data-k="up">${lag != null ? `${esc(fmtTime(up))} · ${dur(lag)}` : esc(fmtTime(up))}</button>` : '')}
      ${step(3, st('bed', !!bed), 'When did you fall asleep?', bedBody, bed ? `<button class="val-btn" data-act="m-clear" data-k="bed">${esc(fmtTime(bed))}</button>` : '')}
      ${items.length ? step(4, st('first', allDone), 'Before anything else', cur === 'first' ? firstBody : '', `${done.filter((d) => items.some((i) => i.id === d)).length}/${items.length}`) : ''}
    </div>`}
    ${cur === 'done' ? `<details class="m-more"><summary>See or change this morning</summary>${firstBody}
      <div class="m-edit">${[['inbed', 'Got in bed', inBedAt], ['bed', 'Fell asleep', bed], ['wake', 'Woke up', wake], ['up', 'Out of bed', up]].map(([k, l, v]) => `<label>${l}<input class="field time" type="time" data-mt="${k}" value="${v || ''}"></label>`).join('')}<button class="btn pri wide" data-act="m-save">SAVE TIMES</button></div></details>` : ''}
  </section>`;
}

/** the tonight card: pick tomorrow's reason, see tomorrow's wake goal */
export function nightCard(t, checkinDone) {
  const nd = nightDate();
  const rec = S.days[nd];
  const tmr = rec?.tmr || '';
  const lo = lightsOut(nd);
  const bedV = rec?.v?.bedtime;
  const late = (m) => (m < 720 ? m + 1440 : m); // after-midnight times count as "later tonight"
  const left = lo ? late(toMin(lo.bed)) - late(toMin(nowHM())) : null;
  const when = left == null ? '' : left > 0 ? `in ${left >= 60 ? `${Math.floor(left / 60)}h ${left % 60}m` : `${left} min`}` : left > -10 ? 'now' : `${-left} min late. Go now.`;

  if (bedV) return `<section class="panel night asleep enter" aria-label="Tonight">
    <h3 class="card-h">GOODNIGHT</h3>
    <p class="night-goal">In bed at <b>${esc(fmtTime(bedV))}</b>.${lo ? ` Up by <b>${esc(fmtTime(lo.wakeBy))}</b>.` : ''}</p>
    ${tmr ? `<p class="night-why">Tomorrow you get up for: <b>${esc(tmr)}</b></p>` : `<div class="why-big empty"><span class="lbl">WHY WILL YOU GET UP TOMORROW?</span>${reasonPicker('', 'tmr-set')}</div>`}
    <p class="hint">Phone on the charger, across the room. That's it.</p>
    <button class="linkish" data-act="bed-undo">Not in bed yet? Undo</button>
  </section>`;

  const step = (n, done, title, body) => `<div class="nstep ${done ? 'done' : ''}"><span class="ms-n">${done ? ICON.tick : n}</span><div><div class="ms-t">${title}</div>${body}</div></div>`;
  return `<section class="panel night enter" aria-label="Tonight">
    <h3 class="card-h">TONIGHT</h3>
    ${lo ? `<div class="lights"><span class="lbl">IN BED, LIGHTS OUT BY</span><b>${esc(fmtTime(lo.bed))}</b><span class="lights-in ${left != null && left <= 30 ? 'hot' : ''}">${when}</span>
      <p>Why this time: ${esc(lo.why)}.</p>
      ${lo.lastBed ? `<p class="last">Last night: in bed ${esc(fmtTime(lo.lastBed))}${lo.lastAsleep ? `, asleep ${esc(fmtTime(lo.lastAsleep))}` : ''}</p>` : ''}</div>
    <div class="cant"><b>Can't fall asleep?</b> After about 20 minutes, get up. Dim light, no phone, something boring. Go back when you're sleepy. Still get up on time tomorrow; that's what makes the next night easier.</div>` : ''}
    <div class="nsteps">
      ${step(1, checkinDone, 'Log today', `<button class="btn wide ${checkinDone ? '' : 'pri'}" data-act="go-checkin" data-slot="night">${checkinDone ? 'DONE · CHANGE' : 'LOG TODAY · 2 MIN'}</button>`)}
      ${step(2, !!tmr, 'Pick why you\'ll get up tomorrow', tmr ? `<p class="night-why"><b>${esc(tmr)}</b> <button class="linkish" data-act="tmr-clear">change</button></p>` : reasonPicker('', 'tmr-set'))}
      ${step(3, false, 'Go to sleep', `<button class="big-btn" data-act="bed-now">I'M GOING TO SLEEP</button><p class="hint">Logs your bedtime. Your morning fills in from it.</p>`)}
    </div>
  </section>`;
}

async function rememberReason(v) {
  const list = reasons().filter((r) => r !== v);
  S.settings.reasons = [v, ...list].slice(0, 8);
  await saveMeta('settings');
}

export function finishCheck(t) {
  const rec = day(t);
  const rt = routHabit();
  const items = rt?.items || [];
  const done = rec.v?.routine || [];
  const full = rec.v.wake && rec.up && S.days[addDays(t, -1)]?.asleep && (!items.length || items.every((it) => done.includes(it.id)));
  if (full && !rec.mDone) { rec.mDone = new Date().toISOString(); saveDay(t); return true; }
  return false;
}

/** handles every data-act from the two cards. returns true if it handled it. */
export async function handle(a, el, ctx) {
  const t = today();
  const r = () => day(t);
  const y = addDays(t, -1);
  const after = (msg) => { if (msg) toast(msg); if (L.autoStartRamps(t)) saveMeta('habits'); ctx.refresh(); };
  switch (a) {
    case 'why-set': case 'why-set-own': case 'tmr-set': case 'tmr-set-own': {
      const own = a.endsWith('-own');
      const v = own ? el.parentElement.querySelector('input').value.trim() : el.dataset.v;
      if (!v) return true;
      L.ui.whyPick = false;
      if (a.startsWith('why')) { r().why = v; saveDay(t); } else { const nd = nightDate(); day(nd).tmr = v; saveDay(nd); }
      if (own) await rememberReason(v);
      sfx.check(); burst(el);
      after(a.startsWith('tmr') ? 'Saved. It\'ll be the first thing you see tomorrow.' : null);
      return true;
    }
    case 'why-change': L.ui.whyPick = true; sfx.tap(); ctx.refresh(); return true;
    case 'bed-now': {
      const nd = nightDate(); day(nd).v.bedtime = nowHM(); saveDay(nd);
      sfx.complete(); burst(el); if (navigator.vibrate) navigator.vibrate([20, 40, 30]);
      await celebrate('GOODNIGHT', 'Phone down. See you in the morning.');
      ctx.refresh(); return true;
    }
    case 'bed-undo': { const nd = nightDate(); delete day(nd).v.bedtime; saveDay(nd); sfx.uncheck(); ctx.refresh(); return true; }
    case 'tmr-clear': { const nd = nightDate(); delete day(nd).tmr; saveDay(nd); sfx.tap(); ctx.refresh(); return true; }
    case 'm-wake-now': {
      const w = wakeHabit(); if (!w) return true;
      r().v.wake = nowHM(); saveDay(t); sfx.complete(); burst(el);
      if (navigator.vibrate) navigator.vibrate([20, 40, 30]);
      const hit = w.target ? L.isHit(w, r().v.wake, t) : true;
      after(hit ? 'Awake and on time. Now feet on the floor.' : 'Logged. Now feet on the floor.');
      return true;
    }
    case 'm-wake-at': return saveTimes({ wake: el.dataset.v }, el, ctx);
    case 'm-save': {
      const vals = {};
      el.parentElement.querySelectorAll('[data-mt]').forEach((i) => { if (i.value) vals[i.dataset.mt] = i.value; });
      return saveTimes(vals, el, ctx);
    }
    case 'm-up-now': case 'm-up-after': {
      const rec = r();
      rec.up = a === 'm-up-now' ? nowHM() : fromMin(Math.min(1439, toMin(rec.v.wake) + Number(el.dataset.m)));
      saveDay(t); sfx.complete(); burst(el);
      const lag = lagMin(rec.v.wake, rec.up);
      const full = finishCheck(t);
      after(lag != null ? `Up. That took ${dur(lag)}.` : 'Up.');
      if (full) celebrate('MORNING DONE', 'You got up. That\'s the win.');
      return true;
    }
    case 'm-bed': {
      const yr = day(y); yr.asleep = el.dataset.v; if (!yr.v.bedtime) yr.v.bedtime = el.dataset.v; saveDay(y); sfx.check(); burst(el);
      const full = finishCheck(t);
      after(null); if (full) celebrate('MORNING DONE', 'You got up. That\'s the win.');
      return true;
    }
    case 'm-clear': {
      const k = el.dataset.k;
      if (k === 'bed') { delete day(y).asleep; saveDay(y); } else if (k === 'up') { delete r().up; saveDay(t); } else { delete r().v.wake; saveDay(t); }
      r().mDone = null; saveDay(t);
      sfx.uncheck(); ctx.refresh(); return true;
    }
  }
  return false;
}

/** Times are saved only when you tap SAVE (or a time button). iPhones report a value the
 *  moment the time wheel opens, so saving on "change" would lock in the current time. */
function saveTimes(v, el, ctx) {
  const t = today(), y = addDays(t, -1);
  const wake = v.wake || S.days[t]?.v?.wake, now = toMin(nowHM());
  if ((v.wake && toMin(v.wake) > now) || (v.up && toMin(v.up) > now)) { toast('That time hasn\'t happened yet. Check AM / PM.'); return true; }
  if (v.up && wake && toMin(v.up) < toMin(wake)) { toast('Out of bed can\'t be before you woke up.'); return true; }
  if (!Object.keys(v).length) { toast('Pick a time first'); return true; }
  if (v.inbed) day(y).v.bedtime = v.inbed;
  if (v.bed) { const yr = day(y); yr.asleep = v.bed; if (!yr.v.bedtime) yr.v.bedtime = v.bed; }
  if (v.inbed || v.bed) saveDay(y);
  if (v.wake) day(t).v.wake = v.wake;
  if (v.up) day(t).up = v.up;
  if (v.wake || v.up) saveDay(t);
  sfx.check(); burst(el);
  const full = finishCheck(t);
  if (L.autoStartRamps(t)) saveMeta('habits');
  toast(v.wake && !v.up ? `Woke up at ${fmtTime(v.wake)}. Saved.` : 'Saved');
  ctx.refresh();
  if (full) celebrate('MORNING DONE', 'You got up. That\'s the win.');
  return true;
}

export function mountInputs(root) {
  root.querySelectorAll('input[data-why]').forEach((inp) => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.parentElement.querySelector('button').click(); } }));
}

/** should Home show the morning card, the night card, or neither? */
export function which() {
  const h = new Date().getHours();
  if (h < 4) return 'night';
  if (h < (S.settings.morningEnds ?? 15)) return 'morning';
  // afternoon: keep the morning card if you haven't gotten up yet
  const rec = S.days[today()];
  if (!rec?.up && h < 18) return 'morning';
  return h >= 18 ? 'night' : null;
}
