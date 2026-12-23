// TODAY'S LIST — exactly what to do today, in the order of the day.
// Morning → during the day → tonight. Each line says the exact target for today.
import { S, day, saveDay, saveMeta } from './db.js';
import { today, addDays, esc, fmtTime, fromMin, toMin, fmtNum, parse, diffDays } from './util.js';
import * as L from './logic.js';
import { ICON, burst, celebrate, toast } from './ui.js';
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
    case 'number': amt = `${fmtNum(tg?.value)} ${h.unit || ''}`.trim(); now = v != null ? `${fmtNum(v, 1)} ${h.unit || ''}` : ''; break;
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

export function todayList(t) {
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
    groups.day.push({ what: pt ? `${pt.day[0] + pt.day.slice(1).toLowerCase()} day` : c.name, amt: `${fmtNum(tg)} ${pt?.name?.toLowerCase() || c.unit}`, now: done && done < tg ? `${done}/${tg}` : '', done: done >= tg, tap: 'td-workout' });
  }

  // tonight
  const nd = t; const lo = lightsOut(nd);
  if (lo) groups.night.push({ what: 'In bed, lights out', amt: `by ${fmtTime(lo.bed)}`, now: rec.v?.bedtime ? fmtTime(rec.v.bedtime) : '', done: !!rec.v?.bedtime, tap: 'td-home' });
  groups.night.push({ what: 'Pick tomorrow\'s reason to get up', done: !!rec.tmr, tap: 'td-home' });
  groups.night.push({ what: 'Log your day', amt: '2 min', done: !!rec.nDone, tap: 'td-open', slot: 'night' });

  const all = [...groups.morning, ...groups.day, ...groups.night];
  const n = all.filter((x) => x.done).length;
  let k = 0;
  const grp = (title, xs) => (xs.length ? `<div class="td-g"><div class="td-gh">${title}<span>${xs.filter((x) => x.done).length}/${xs.length}</span></div>${xs.map((x) => row(x, k++)).join('')}</div>` : '');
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
