// TODAY'S LIST — exactly what to do today, in the order of the day.
// Morning → during the day → tonight. Each line says the exact target for today.
import { S, day, saveDay, saveMeta } from './db.js';
import { today, addDays, esc, fmtTime, fromMin, toMin, fmtNum, parse, diffDays, weekStart } from './util.js';
import * as L from './logic.js';
import { ICON, burst, celebrate, toast, hIcon } from './ui.js';
import { RUN_DAYS } from './defaults.js';
import { sfx } from './sound.js';
import { spark } from './charts.js';

const live = (id) => S.habits.find((h) => h.id === id && L.LIVE.includes(h.status));
export const UP_GOAL = 15; // minutes from waking to out of bed

// ---------- 5K plan ----------
export const runDays = () => S.settings.runDays || RUN_DAYS;
export function runPlan(t = today()) {
  const m = S.milestones.find((x) => x.id === '5k');
  if (!m || !m.steps?.length) return null;
  const idx = m.steps.findIndex((s) => !s.done);
  if (idx < 0) return { m, finished: true };
  const since = m.steps.filter((s) => s.done).map((s) => s.done).sort().pop() || m.start;
  let runs = 0;
  for (let d = since; d <= t; d = addDays(d, 1)) if (S.days[d]?.run) runs++;
  return { m, idx, step: m.steps[idx], n: m.steps.length, runs, ready: runs >= 3, isDay: runDays().includes(parse(t).getDay()) || !!S.days[t]?.run, doneToday: !!S.days[t]?.run };
}

// ---------- bedtime ----------
/**
 * In-bed time for tonight. The strictest of three rules wins (but never earlier than your bedtime goal):
 *  1. sleep math: tomorrow's wake-up target − your sleep goal − 15 min to fall asleep
 *  2. a bedtime path: from your starting bedtime to your goal (default 11:00 PM) over the same 14 days as waking up
 *  3. beat last night: 15 minutes earlier than you actually got in bed last night
 */
export const BED_GOAL = '23:00';
export function lightsOut(nd) {
  const wake = live('wake'), sleep = S.habits.find((x) => x.type === 'sleep' && L.LIVE.includes(x.status) && x.target);
  if (!wake?.target) return null;
  const late = (m) => (m < 720 ? m + 1440 : m); // after-midnight counts as later
  const tmr = addDays(nd, 1);
  const wt = L.effTarget(wake, tmr) || wake.target;
  const wakeBy = wt.op === 'between' ? wt.value2 : wt.value;
  const hrs = Number((sleep && (L.effTarget(sleep, tmr) || sleep.target).value) || 8);
  const goal = late(toMin(S.settings.bedGoal || BED_GOAL));

  const rules = [];
  rules.push({ m: late((toMin(wakeBy) - Math.round(hrs * 60) - 15 + 1440) % 1440), why: `${hrs}h of sleep before your ${fmtTime(wakeBy)} wake-up` });
  const startBed = late(toMin(S.settings.baseline?.bed || '01:00'));
  const startDay = wake.ramp?.start || S.settings.warmupStart || nd;
  const days = wake.ramp?.days || 14;
  const k = Math.min(1, Math.max(0, diffDays(startDay, nd) / days));
  if (startBed > goal) rules.push({ m: Math.round(startBed + (goal - startBed) * k), why: `day ${Math.min(days, Math.round(k * days))} of ${days} on your bedtime path to ${fmtTime(fromMin(goal % 1440))}` });
  const last = S.days[addDays(nd, -1)]?.v?.bedtime;
  if (last) rules.push({ m: late(toMin(last)) - 15, why: `15 min earlier than last night (${fmtTime(last)})` });

  const pick = rules.reduce((x, y) => (y.m < x.m ? y : x));
  const m = Math.max(goal, Math.floor(pick.m / 5) * 5);
  return { bed: fromMin(m % 1440), wakeBy, hrs, why: m === goal && pick.m < goal ? 'your bedtime goal' : pick.why, lastBed: last || null, lastAsleep: S.days[addDays(nd, -1)]?.asleep || null };
}

// ---------- the list ----------
const TODO = {
  physical: 'Move your body', move: 'Walk or run', cook: 'Cook', screen: 'Screen time',
};
function lineFor(h, t) {
  const tg = L.effTarget(h, t);
  const st = L.dayState(h, t);
  const v = L.getVal(h, t);
  let what = TODO[h.id] || L.nameOf(h), amt = '', now = '';
  switch (h.type) {
    case 'number': amt = `${fmtNum(tg?.value, tg?.value % 1 ? 1 : 0)} ${h.unit || ''}`.trim(); now = v != null ? `${fmtNum(v, 1)} ${h.unit || ''}` : ''; break;
    case 'count': { const n = tg?.value ?? 1; amt = `${n} ${(h.unit || '').replace(/s$/, n === 1 ? '' : 's')}`.trim(); } now = v != null ? String(v) : ''; break;
    case 'duration': amt = `under ${L.stepText(h, tg).replace('≤ ', '')}`; now = v != null ? L.stepText(h, { op: '=', value: v }).replace('≥ ', '') : ''; break;
    case 'activity': amt = tg?.value > 1 ? `${tg.value}+ min` : ''; now = v?.min ? `${v.min} min` : ''; break;
    default: amt = '';
  }
  if (h.id === 'personal' && h.private) what = L.nameOf(h);
  const sub = h.type === 'activity' && !amt ? 'Gym, walk, sport: anything counts' : '';
  return { id: h.id, what, amt, sub, now, done: st === 'hit', tap: h.type === 'check' ? 'td-check' : 'td-open', slot: h.slot, h };
}

const row = (x, k) => `
  <button class="td ${x.done ? 'done' : ''} ${x.now && !x.done ? 'part' : ''}" style="--k:${k}" data-act="${x.tap}" ${x.id ? `data-id="${x.id}"` : ''} ${x.slot ? `data-slot="${x.slot}"` : ''}>
    <span class="td-bx" aria-hidden="true">${ICON.tick}</span>
    <span class="td-t"><b>${esc(x.what)}</b>${x.amt ? ` <span class="td-a">${esc(x.amt)}</span>` : ''}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span>
    ${x.now ? `<span class="td-n">${esc(x.now)}</span>` : ''}
    <span class="sr">${x.done ? 'done' : 'not done'}</span>
  </button>`;

let lastCount = null;
/** first time everything on the list is ticked today: a big moment */
export async function checkPerfect() {
  const c = lastCount; if (!c || !c.all || c.n < c.all) return;
  const r = day(c.t); if (r.perfect) return;
  r.perfect = true; saveDay(c.t);
  sfx.graduate();
  await celebrate('PERFECT DAY', `All ${c.all} done. This is what the year is made of.`);
}

/** the list as data (used by Home and the computer wallpaper) */
export function todayGroups(t) {
  const rec = S.days[t] || { v: {} };
  const groups = { morning: [], day: [], night: [] };

  // morning
  const wake = live('wake');
  if (wake) {
    const tg = L.effTarget(wake, t);
    const by = tg ? (tg.op === 'between' ? tg.value2 : tg.value) : null;
    groups.morning.push({ what: 'Wake up', amt: by ? `by ${fmtTime(by)}` : '', now: rec.v?.wake ? fmtTime(rec.v.wake) : '', done: !!rec.v?.wake && L.isHit(wake, rec.v.wake, t), tap: 'td-home' });
  }
  const lag = rec.v?.wake && rec.up ? toMin(rec.up) - toMin(rec.v.wake) : null;
  groups.morning.push({ what: 'Get out of bed', amt: `within ${UP_GOAL} min`, now: lag != null ? `${lag} min` : '', done: lag != null && lag <= UP_GOAL, tap: 'td-home' });
  const rt = live('routine');
  if (rt?.items?.length) {
    const d = (rec.v?.routine || []).filter((id) => rt.items.some((i) => i.id === id)).length;
    groups.morning.push({ what: 'Before anything else', amt: `${rt.items.length} things`, now: d && d < rt.items.length ? `${d}/${rt.items.length}` : '', done: d === rt.items.length, tap: 'td-home' });
  }

  // during the day
  const skip = new Set(['wake', 'sleep', 'routine', 'bedtime']);
  L.targeted().filter((h) => !skip.has(h.id) && h.type !== 'text').forEach((h) => groups.day.push(lineFor(h, t)));
  const rp = runPlan(t);
  if (rp && !rp.finished && rp.isDay) groups.day.unshift({ what: 'Run day', sub: rp.step.text, now: '', done: rp.doneToday, tap: 'td-run' });
  for (const c of L.activeChallenges().filter(L.isReps)) {
    const pt = L.chPart(c, t), done = L.chDone(c, t), tg = L.chTarget(c, t);
    const owe = Math.max(0, -L.chPace(c).balance), extra = Math.ceil(owe / 3);
    groups.day.push({ what: pt ? `${pt.day[0] + pt.day.slice(1).toLowerCase()} day` : c.name, amt: `${fmtNum(tg + extra)} ${pt?.name?.toLowerCase() || c.unit}`, sub: extra ? `${fmtNum(tg)} + ${extra} make-up` : '', now: done && done < tg ? `${done}/${tg}` : '', done: done >= tg, tap: 'td-workout' });
  }

  // tonight
  const nd = t; const lo = lightsOut(nd);
  if (lo) groups.night.push({ what: 'In bed, lights out', amt: `by ${fmtTime(lo.bed)}`, now: rec.v?.bedtime ? fmtTime(rec.v.bedtime) : '', done: !!rec.v?.bedtime, tap: 'td-home' });
  groups.night.push({ what: 'Pick tomorrow\'s reason to get up', done: !!rec.tmr, tap: 'td-home' });
  groups.night.push({ what: 'Log your day', amt: '2 min', done: !!rec.nDone, tap: 'td-open', slot: 'night' });

  return groups;
}

export function todayList(t) {
  const groups = todayGroups(t);
  const all = [...groups.morning, ...groups.day, ...groups.night];
  const n = all.filter((x) => x.done).length;
  let k = 0;
  // a finished section folds itself away (tap to open it again)
  const grp = (title, xs) => {
    if (!xs.length) return '';
    const d = xs.filter((x) => x.done).length, all = d === xs.length;
    return `<details class="td-g ${all ? 'all' : ''}" ${all ? '' : 'open'}><summary class="td-gh"><span>${title}${all ? ' · DONE' : ''}</span><span>${all ? ICON.tick : ''}${d}/${xs.length}</span></summary>${xs.map((x) => row(x, k++)).join('')}</details>`;
  };
  lastCount = { n, all: all.length, t };
  return `<section class="panel todo enter" aria-label="Today's list">
    <div class="todo-h"><div><h3 class="card-h">TODAY'S LIST</h3><p class="hint" style="margin:4px 0 0">Do these and today is a win.</p></div>
      <div class="todo-n"><b class="num" data-count="${n}">${n}</b><span>/ ${all.length}</span></div></div>
    <div class="todo-bar"><i style="--w:${all.length ? (n / all.length) * 100 : 0}%"></i></div>
    ${grp('MORNING', groups.morning)}${grp('DURING THE DAY', groups.day)}${grp('TONIGHT', groups.night)}
  </section>`;
}

/** the run-plan panel shown on run days */
export function runPanel(t) {
  const rp = runPlan(t);
  if (!rp) return '';
  if (rp.finished) return `<section class="panel run enter"><h3 class="card-h">5K: DONE</h3><p class="hint">You can run a 5K without stopping. Keep 2–3 easy runs a week.</p></section>`;
  const pct = rp.idx / rp.n;
  return `<section class="panel run enter" id="run">
    <div class="between"><h3 class="card-h">5K PLAN</h3><span class="lbl">STEP ${rp.idx + 1} OF ${rp.n}</span></div>
    <div class="run-steps">${rp.m.steps.map((s, i) => `<i class="${s.done ? 'on' : i === rp.idx ? 'now' : ''}" style="--k:${i}"></i>`).join('')}</div>
    <p class="run-now">${esc(rp.step.text)}</p>
    <p class="hint">${rp.isDay ? 'Today is a run day.' : `Run days: ${runDays().map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ')}.`} Runs at this step: <b>${rp.runs}</b>${rp.ready ? '. Felt OK? Move up.' : ' (do 3, then move up)'}</p>
    <div class="run-btns">
      <button class="big-btn ${rp.doneToday ? 'ghost' : ''}" data-act="td-run">${rp.doneToday ? 'RAN TODAY' : 'I DID TODAY\'S RUN'}</button>
      ${rp.runs >= 1 ? `<button class="btn wide ${rp.ready ? 'pri' : ''}" data-act="run-next">NEXT STEP →</button>` : ''}
    </div>
    <div class="run-pace">${(() => { const p = L.msPace(rp.m); return `<span>${Math.round(pct * 100)}% of the way</span><span>${p.label} · goal Dec 31</span>`; })()}</div>
  </section>`;
}

// ---------- GET BACK ON TRACK: how to make up what you missed ----------
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function catchUp(t = today()) {
  const out = [];
  const y = addDays(t, -1);
  const ws = weekStart(t);
  const daysLeft = 7 - diffDays(ws, t); // including today, through Sunday
  const left = Array.from({ length: daysLeft }, (_, i) => DAY[parse(addDays(t, i)).getDay()]);

  // sleep + wake: you can't bank sleep, so the make-up is the same plan, done on time
  const wake = live('wake');
  if (wake && L.dayState(wake, y) === 'miss') {
    const lo = lightsOut(t);
    out.push({ ic: 'sun', imp: 6, what: 'Woke up late yesterday', plan: `Don't sleep in to make up for it. Get up on time today${lo ? ` and be in bed by <b>${fmtTime(lo.bed)}</b> tonight` : ''}. One on-time morning resets it.` });
  }

  // habits with a days-a-week target
  for (const h of L.targeted()) {
    if (['wake', 'sleep', 'bedtime'].includes(h.id) || h.type === 'text') continue;
    const per = L.effTarget(h, t)?.perWeek ?? 7;
    let hits = 0;
    for (let d = ws; d < t; d = addDays(d, 1)) if (L.dayState(h, d) === 'hit') hits++;
    const doneToday = L.dayState(h, t) === 'hit';
    if (doneToday) hits++;
    const need = per - hits;
    const missedY = y >= ws && ['miss', 'gap'].includes(L.dayState(h, y)) && h.since && y >= h.since;
    const slack = (daysLeft - (doneToday ? 1 : 0)) - need;
    if (need <= 0 || (slack > 1 && !missedY)) continue;
    const name = L.nameOf(h);
    let plan;
    if (slack < 0) plan = `${per}/7 is out of reach this week. Do it every day left (${left.join(', ')}) and you finish at <b>${hits + daysLeft - (doneToday ? 1 : 0)}/7</b>. It resets Monday.`;
    else if (slack === 0) plan = `<b>${need} more</b> this week and ${need} day${need === 1 ? '' : 's'} left. Every day counts now: ${left.slice(doneToday ? 1 : 0).join(', ')}.`;
    else plan = `<b>${need} more</b> this week. Make-up day: <b>${doneToday ? left[1] || 'Sunday' : 'today'}</b>.${missedY ? ' Missed yesterday, so don\'t miss twice.' : ''}`;
    if (h.target?.op === '<=') plan = `${need} more good day${need === 1 ? '' : 's'} needed this week. There's no extra to do here: just keep today ${L.stepText(h, L.effTarget(h, t)).replace('≤', 'under')}.`;
    else if (h.tiny) plan += ` Bad day? Just: ${esc(h.tiny)}`;
    out.push({ ic: h.icon, imp: L.impactOf ? L.impactOf(h) : (h.impact || 3), what: name, plan, id: h.id });
  }

  // workout reps: spread what you owe over the next 3 days
  for (const c of L.activeChallenges().filter(L.isReps)) {
    const p = L.chPace(c);
    if (p.balance >= 0) continue;
    const owe = -p.balance, extra = Math.ceil(owe / 3);
    const nm = (p.part?.name || c.name).toLowerCase();
    out.push({ ic: 'lift', imp: 3, what: `${p.part ? p.part.day[0] + p.part.day.slice(1).toLowerCase() + ' day: ' : ''}${owe} ${nm} behind`, plan: `Add <b>${extra} extra</b> today (${fmtNum(p.todayTarget + extra)} total) and on the next ${p.part ? 'two ' + p.part.day.toLowerCase() + ' days' : 'two days'}. Split it into an extra set or two.`, extra, cid: c.id });
  }

  // 5K plan: a missed run day moves to today
  const rp = runPlan(t);
  if (rp && !rp.finished && !rp.isDay && runDays().includes(parse(y).getDay()) && !S.days[y]?.run) {
    out.push({ ic: 'run', imp: 4, what: `Missed ${DAY[parse(y).getDay()]}'s run`, plan: `Do it today instead: ${esc(rp.step.text)}. Then back to the normal days.`, run: true });
  }
  return out.sort((a, b) => b.imp - a.imp).slice(0, 4);
}

export function catchUpPanel(t) {
  const items = catchUp(t);
  if (!items.length) return '';
  return `<section class="panel catchup enter" aria-label="Get back on track">
    <div class="between"><h3 class="card-h">GET BACK ON TRACK</h3><span class="cu-n">${items.length}</span></div>
    <p class="hint" style="margin:4px 0 0">You slipped on a few things. Here's exactly how to make them up.</p>
    ${items.map((x, i) => `<div class="cu" style="--k:${i}"><span class="cu-ic">${hIcon(x.ic)}</span><div><b>${esc(x.what)}</b><p>${x.plan}</p>${x.run ? '<button class="btn sm pri" data-act="td-run">I DID IT TODAY</button>' : ''}${x.id ? `<button class="linkish" data-act="td-open" data-id="${x.id}" data-slot="${(S.habits.find((h) => h.id === x.id) || {}).slot || 'night'}">Log it</button>` : ''}</div></div>`).join('')}
  </section>`;
}

/** row graphs: 14-day bars for a habit (used on Home rows) */
export const habitSpark = (h) => spark(h, 14);

export async function handle(a, el, ctx) {
  const t = today();
  switch (a) {
    case 'td-home': sfx.tap(); window.scrollTo({ top: 0, behavior: 'smooth' }); return true;
    case 'td-workout': sfx.tap(); document.querySelector('.chal')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return true;
    case 'td-open': sfx.nav(); ctx.go('checkin', { slot: el.dataset.slot || 'night', focus: el.dataset.id }); return true;
    case 'td-check': {
      const h = S.habits.find((x) => x.id === el.dataset.id); if (!h) return true;
      const r = day(t); const on = r.v[h.id] !== true;
      if (on) r.v[h.id] = true; else delete r.v[h.id];
      saveDay(t);
      el.classList.toggle('done', on);
      if (on) { sfx.check(); burst(el.querySelector('.td-bx')); } else sfx.uncheck();
      setTimeout(() => ctx.refresh(), 450);
      return true;
    }
    case 'td-run': {
      const r = day(t); r.run = !r.run; saveDay(t);
      if (r.run) { sfx.complete(); burst(el); toast('Run logged. Add the miles tonight.'); } else sfx.uncheck();
      setTimeout(() => ctx.refresh(), 450);
      return true;
    }
    case 'run-next': {
      const rp = runPlan(t); if (!rp || rp.finished) return true;
      rp.step.done = t; await saveMeta('milestones');
      sfx.graduate();
      const nx = runPlan(t);
      await celebrate(nx.finished ? '5K UNLOCKED' : `STEP ${rp.idx + 2}`, nx.finished ? 'You can run it nonstop' : nx.step.text);
      ctx.refresh(); return true;
    }
  }
  return false;
}
