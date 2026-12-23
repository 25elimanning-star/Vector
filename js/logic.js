// ============================================================
//  THE MATH — on-pace bars, chains, the 1% meter, challenges, focus.
//  All thresholds are in CONFIG so they're easy to tweak.
// ============================================================
import { S } from './db.js';
import { today, addDays, diffDays, toMin, fromMin, clamp, avg, parse, ymd, weekStart, fmtTime, fmtDur, fmtNum, sum } from './util.js';

export const CONFIG = {
  onTrack: 0.95,     // habit hit-rate ÷ target at or above this = green
  slipping: 0.75,    // at or above this = yellow, below = red
  fullDay: 0.8,      // day score for a full +1%
  halfDay: 0.5,      // day score for +0.5%
  edgeBonus: 1.0025, // finishing the daily EDGE
  focusDays: 14,     // focus period
  focusHits: 11,     // hits needed in the last 14 days to graduate
  automatic: 66,     // median days to automaticity (Lally et al.)
};

// ---------- season ----------
const plusYear = (s) => { const d = parse(s); d.setFullYear(d.getFullYear() + 1); return ymd(d); };
export const periodStartFor = (date) => (date >= S.settings.seasonStart ? S.settings.seasonStart : S.settings.warmupStart);
export const dayIndexFor = (date) => diffDays(periodStartFor(date), date) + 1;

export function seasonInfo() {
  const s = S.settings, t = today();
  const warm = t < s.seasonStart;
  const start = warm ? s.warmupStart : s.seasonStart;
  const end = warm ? addDays(s.seasonStart, -1) : addDays(plusYear(s.seasonStart), -1);
  const len = diffDays(start, end) + 1;
  const dayN = diffDays(start, t) + 1;
  return { warm, start, end, len, dayN, pct: clamp(dayN / len, 0, 1), year: parse(s.seasonStart).getFullYear(), seasonStart: s.seasonStart };
}

// ---------- habits ----------
export const LIVE = ['focus', 'active', 'built'];
export const tracked = () => S.habits.filter((h) => LIVE.includes(h.status));
export const impactOf = (h) => Number(h.impact ?? 3);
export const byImpact = (a, b) => impactOf(b) - impactOf(a);
export const targeted = () => tracked().filter((h) => h.target).sort(byImpact);
export const ui = { reveal: false };
export const nameOf = (x) => (x.private && S.settings.hidePrivate && !ui.reveal ? (x.nick || '• • •') : x.name);

export function sleepHours(h, date) {
  const man = S.days[date]?.v?.[h.id];
  if (typeof man === 'number') return man;
  const w = toMin(S.days[date]?.v?.[h.wakeId || 'wake']);
  const prev = S.days[addDays(date, -1)];
  const b = toMin(prev?.asleep || prev?.v?.[h.bedId || 'bedtime']); // when you fell asleep beats when you got in bed
  if (w == null || b == null) return null;
  const bm = b < 720 ? b + 1440 : b; // after-midnight bedtimes
  const hrs = (w + 1440 - bm) / 60;
  return hrs > 0 && hrs < 16 ? Math.round(hrs * 100) / 100 : null;
}

export const getVal = (h, date) => (h.type === 'sleep' ? sleepHours(h, date) : S.days[date]?.v?.[h.id]);

const cmp = (a, t) => {
  if (a == null || isNaN(a)) return false;
  if (t.op === '<=') return a <= Number(t.value);
  if (t.op === 'between') return a >= Number(t.value) && a <= Number(t.value2);
  return a >= Number(t.value ?? 0);
};

export function hasVal(h, v) {
  if (v == null || v === '') return false;
  if (h.type === 'checklist') return Array.isArray(v) && v.length > 0;
  if (h.type === 'activity') return !!(v.type || v.min);
  if (h.type === 'check') return v === true;
  return true;
}

// ---------- gradual paths (ramps) ----------
// h.ramp = { days, start, from }. Day 0 of the path = "from" (where you are now); day N = the full goal.
// Each day in between gets its own step target, so you're judged on today's step, not the final goal.
export const NUM_RAMP = ['time', 'sleep', 'number', 'duration', 'activity'];
export function rampKind(h) {
  if (!h.target) return null;
  if (NUM_RAMP.includes(h.type) && h.target.op && !(h.type === 'activity' && !(h.target.value > 1))) return 'num';
  return 'freq'; // checkboxes etc: ramp how many days a week
}
const gran = (h) => {
  if (h.type === 'time' || h.type === 'duration' || h.type === 'activity') return 5;
  if (h.type === 'sleep') return 0.25;
  const g = Math.abs(Number(h.target?.value) || 0);
  if (h.type === 'number' && g < 10) return 0.1; // small numbers like miles step by tenths
  return g >= 1000 ? 100 : g >= 100 ? 10 : 1;
};
export const numOf = (h, v) => (v == null || v === '' ? null : h.type === 'time' ? toMin(v) : h.type === 'activity' ? (v.min ?? null) : Number(v));
const valOf = (h, n) => (h.type === 'time' ? fromMin(n) : h.type === 'activity' ? { type: 'Other', min: n } : n);
const roundFav = (n, g, up) => Number(((up ? Math.ceil(n / g - 1e-9) : Math.floor(n / g + 1e-9)) * g).toFixed(2));
const lerp = (a, b, k) => a + (b - a) * k;

export const rampActive = (h) => !!(h.ramp && h.ramp.start && h.ramp.from != null && h.target);

/** the target that applies on a given date (today's step while on a path) */
export function effTarget(h, date) {
  const t = h.target;
  if (!t || !rampActive(h) || !date || date < h.ramp.start) return t;
  const r = h.ramp;
  const k = clamp(diffDays(r.start, date) / Math.max(1, r.days), 0, 1);
  if (k >= 1) return t;
  if (rampKind(h) === 'freq') return { ...t, perWeek: Math.round(lerp(Number(r.from), t.perWeek ?? 7, k)) };
  const out = { ...t }, g = gran(h), isT = h.type === 'time';
  const N = (v) => (isT ? toMin(v) : Number(v));
  const back = (n) => (isT ? fromMin(n) : n);
  const f = N(r.from);
  if (t.op === 'between') {
    const lo = N(t.value), hi = N(t.value2);
    if (f > hi) out.value2 = back(roundFav(lerp(f, hi, k), g, true));
    else if (f < lo) out.value = back(roundFav(lerp(f, lo, k), g, false));
  } else if (t.op === '>=') { const goal = N(t.value); if (f < goal) out.value = back(roundFav(lerp(f, goal, k), g, false)); }
  else if (t.op === '<=') { const goal = N(t.value); if (f > goal) out.value = back(roundFav(lerp(f, goal, k), g, true)); }
  return out;
}

/** start paths automatically: number paths from your first logged value, days-a-week paths right away */
export function autoStartRamps(date) {
  let changed = false;
  for (const h of tracked()) {
    const r = h.ramp;
    if (!r || r.start || !h.target) continue;
    if (rampKind(h) === 'freq') { r.start = date; r.from = r.from ?? Math.max(1, (h.target.perWeek ?? 7) - 3); changed = true; continue; }
    const n = numOf(h, getVal(h, date));
    if (n == null || isNaN(n)) continue;
    r.start = date;
    // a starting point you set (SYSTEM → baseline) wins; otherwise your first log is day 1
    if (r.from == null) r.from = h.type === 'time' ? fromMin(n) : n; // already at goal → the path is simply complete
    changed = true;
  }
  return changed;
}

/** where you are on your path: today's step, tomorrow's, ahead/behind in days */
export function pathInfo(h) {
  const kind = rampKind(h);
  if (!kind || !h.ramp) return { kind, state: 'none' };
  const r = h.ramp, t = today();
  if (!rampActive(h)) return { kind, state: 'pending', days: r.days };
  const total = Math.max(1, r.days);
  const idx = clamp(diffDays(r.start, t), 0, total);
  const end = addDays(r.start, total);
  const steps = Array.from({ length: total + 1 }, (_, i) => ({ i, date: addDays(r.start, i), tgt: effTarget(h, addDays(r.start, i)) }));
  let reach = -1, recent = null;
  if (kind === 'num') {
    const vals = [];
    for (let k = 0; k < 7 && vals.length < 3; k++) { const n = numOf(h, getVal(h, addDays(t, -k))); if (n != null && !isNaN(n)) vals.push(n); }
    if (vals.length) {
      recent = avg(vals);
      const rv = valOf(h, h.type === 'time' ? Math.round(recent) : recent);
      for (let i = total; i >= 0; i--) if (isHit(h, rv, steps[i].date)) { reach = i; break; }
    }
  } else {
    const r7 = rate(h, 7);
    if (r7) { recent = r7.hits; for (let i = total; i >= 0; i--) if ((steps[i].tgt.perWeek ?? 7) <= r7.hits) { reach = i; break; } }
  }
  const delta = reach < 0 ? null : reach - idx;
  const status = recent == null ? 'cal' : reach >= total ? 'done' : reach < 0 ? 'behind' : delta >= 1 ? 'ahead' : delta === 0 ? 'on' : delta >= -3 ? 'slip' : 'behind';
  const label = recent == null ? 'LOG A FEW DAYS FIRST' : reach >= total ? 'AT GOAL LEVEL' : reach < 0 ? 'BELOW START' : delta >= 1 ? `AHEAD ${delta}D` : delta === 0 ? 'ON PACE' : `BEHIND ${-delta}D`;
  return { kind, state: idx >= total ? 'complete' : 'active', total, idx, end, steps, today: steps[idx].tgt, tomorrow: steps[Math.min(total, idx + 1)].tgt, reach, recent, delta, status, label };
}

/** short text for the moving part of a target: "BY 9:50 AM", "≥ 6,500", "4/7 DAYS" */
export function stepText(h, tgt) {
  if (!tgt) return '';
  if (rampKind(h) === 'freq') return `${tgt.perWeek ?? 7}/7 DAYS`;
  const f = (v) => (h.type === 'time' ? fmtTime(v) : h.type === 'duration' ? fmtDur(v) : h.type === 'sleep' ? `${v}H` : h.type === 'activity' ? `${v} MIN` : fmtNum(v, v % 1 ? 1 : 0));
  if (tgt.op === 'between') {
    if (h.type === 'time' && tgt.value2 !== h.target.value2) return `BY ${f(tgt.value2)}`;
    if (h.type === 'time' && tgt.value !== h.target.value) return `AFTER ${f(tgt.value)}`;
    return `${f(tgt.value)}–${f(tgt.value2)}`;
  }
  if (h.type === 'time') return `${tgt.op === '<=' ? 'BY' : 'AFTER'} ${f(tgt.value)}`;
  return `${tgt.op === '<=' ? '≤' : '≥'} ${f(tgt.value)}`;
}

export function isHit(h, v, date = null) {
  if (!hasVal(h, v)) return false;
  const t = (date ? effTarget(h, date) : h.target) || {};
  switch (h.type) {
    case 'check': return v === true;
    case 'text': return String(v).trim().length > 0;
    case 'checklist': { const ids = (h.items || []).map((i) => i.id); return ids.length > 0 && ids.every((id) => v.includes(id)); }
    case 'activity': return (v.min || 0) >= (t.value > 1 ? t.value : 0);
    case 'time':
      if (!t.op) return true;
      return t.op === 'between'
        ? toMin(v) >= toMin(t.value) && toMin(v) <= toMin(t.value2)
        : cmp(toMin(v), { op: t.op, value: toMin(t.value) });
    default: return t.op ? cmp(Number(v), t) : true;
  }
}

/** 'hit' | 'miss' | 'gap' (no check-in that day) | 'pending' (today, not yet) | 'off' (before habit started) | 'future' */
export function dayState(h, date) {
  const t = today();
  if (!h.since || date < h.since) return 'off';
  if (date > t) return 'future';
  if (isHit(h, getVal(h, date), date)) return 'hit';
  if (date === t) return 'pending';
  return S.days[date] ? 'miss' : 'gap';
}

export function rate(h, n) {
  const t = today();
  const end = dayState(h, t) === 'hit' ? t : addDays(t, -1);
  let start = addDays(end, -(n - 1));
  const ps = periodStartFor(end);
  if (start < ps) start = ps;
  if (h.since && start < h.since) start = h.since;
  if (!h.since || start > end) return null;
  let hits = 0, cnt = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) { cnt++; if (dayState(h, d) === 'hit') hits++; }
  return { rate: hits / cnt, hits, cnt };
}

export const targetRate = (h) => (effTarget(h, today())?.perWeek ?? 7) / 7;

export function habitPace(h) {
  const t = targetRate(h);
  const r7 = rate(h, 7), r30 = rate(h, 30);
  if (!r7) return { status: 'new', label: 'NEW', ratio: null, fill: 0, target: t, r7, r30 };
  const blended = r30 && r30.cnt > 7 ? 0.6 * r7.rate + 0.4 * r30.rate : r7.rate;
  const ratio = blended / t;
  let status = ratio >= CONFIG.onTrack ? 'on' : ratio >= CONFIG.slipping ? 'slip' : 'behind';
  if (r7.cnt < 3) status = 'cal';
  const label = { on: ratio > 1.05 && r7.cnt >= 7 ? 'AHEAD' : 'ON TRACK', slip: 'SLIPPING', behind: 'BEHIND', cal: 'STARTING' }[status];
  return { status, label, ratio, fill: blended, target: t, r7, r30 };
}

/** "never miss twice" chain: one miss cracks it, two in a row breaks it */
export function chain(stateFn, since) {
  const t = today();
  let d = stateFn(t) === 'hit' ? t : addDays(t, -1);
  let count = 0, misses = 0, cracked = false, first = true;
  const stop = since || S.settings.warmupStart;
  while (d >= stop) {
    if (stateFn(d) === 'hit') { count++; misses = 0; }
    else { if (first) cracked = true; if (++misses >= 2) break; }
    first = false;
    d = addDays(d, -1);
  }
  return { count, cracked: cracked && count > 0 };
}
export const habitChain = (h) => chain((d) => dayState(h, d), h.since);
export const checkinChain = () => chain((d) => {
  const r = S.days[d];
  return r && (r.mDone || r.nDone || Object.keys(r.v || {}).length) ? 'hit' : 'miss';
}, S.settings.warmupStart);

export function targetText(h, date = null) {
  const t = date ? effTarget(h, date) : h.target;
  if (!t) return 'LOG';
  const pw = `${t.perWeek ?? 7}/7`;
  const sym = t.op === '<=' ? '≤' : '≥';
  switch (h.type) {
    case 'time': return t.op === 'between' ? `${fmtTime(t.value)}–${fmtTime(t.value2)} · ${pw}` : `${sym} ${fmtTime(t.value)} · ${pw}`;
    case 'duration': return `${sym} ${fmtDur(t.value)} · ${pw}`;
    case 'sleep': return `${sym} ${t.value}h · ${pw}`;
    case 'activity': return `${t.value > 1 ? `${t.value}+ min` : 'ANY'} · ${pw}`;
    case 'number': case 'count': case 'slider': return t.op ? `${sym} ${fmtNum(t.value, t.value % 1 ? 1 : 0)} · ${pw}` : pw;
    default: return pw;
  }
}

// ---------- challenges ----------
export const activeChallenges = () => S.challenges.filter((c) => c.enabled && c.start);
export const isReps = (c) => c.kind === 'ramp' || c.kind === 'split';
const chStart = (c, date) => { const ps = periodStartFor(date); return c.start > ps ? c.start : ps; };

/** split = rotating days (legs → push → pull …); each exercise gets a little harder every time its day comes back */
export function chPart(c, date) {
  if (c.kind !== 'split' || !c.parts?.length) return null;
  const n = diffDays(chStart(c, date), date); // 0 on the first day
  const k = c.parts.length;
  return { ...c.parts[n % k], idx: n % k, occ: Math.floor(n / k) + 1 };
}

export function chTarget(c, date) {
  let v;
  if (c.kind === 'split') {
    const p = chPart(c, date);
    v = Math.round((Number(p.base) + Number(p.inc) * (p.occ - 1)) * (Number(c.mult) || 1));
    if (Number(p.cap)) v = Math.min(v, Number(p.cap));
  } else {
    v = Math.round((Number(c.base) + Number(c.perDay) * dayIndexFor(date)) * (Number(c.mult) || 1));
    if (Number(c.cap)) v = Math.min(v, Number(c.cap));
  }
  return Math.max(1, v);
}
export const chDone = (c, date) => S.days[date]?.ch?.[c.id] ?? (isReps(c) ? 0 : false);
export const challengeHit = (c, date) => (isReps(c) ? chDone(c, date) >= chTarget(c, date) : chDone(c, date) === true);

export function chPace(c) {
  const t = today();
  let start = c.start;
  if (isReps(c)) {
    start = chStart(c, t);
    const part = chPart(c, t);
    let exp = 0, got = 0, pExp = 0, pGot = 0;
    for (let d = start; d < t; d = addDays(d, 1)) {
      const e = chTarget(c, d), g = chDone(c, d);
      exp += e; got += g;
      if (part && chPart(c, d).idx === part.idx) { pExp += e; pGot += g; } // split: pace per exercise
    }
    const tt = chTarget(c, t), td = chDone(c, t);
    const balance = (part ? pGot - pExp : got - exp) + Math.max(0, td - tt);
    const status = balance > 0 ? 'ahead' : balance === 0 ? 'on' : balance > -tt ? 'slip' : 'behind';
    const label = balance > 0 ? `AHEAD +${fmtNum(balance)}` : balance === 0 ? 'ON PACE' : `BEHIND ${fmtNum(-balance)}`;
    return { kind: 'ramp', part, unit: part?.unit || c.unit, sets: part?.sets || c.sets, todayTarget: tt, todayDone: td,
      total: got + td, expected: exp + tt, balance, status, label, ratio: exp ? got / exp : 1, dayN: dayIndexFor(t) };
  }
  const len = c.length || 30;
  const before = diffDays(start, t); // full days before today
  const finished = before >= len;
  const span = Math.min(before + 1, len);
  let doneN = 0;
  for (let i = 0; i < span; i++) if (chDone(c, addDays(start, i)) === true) doneN++;
  const todayDone = !finished && chDone(c, t) === true;
  const expected = Math.min(before, len);
  const prior = doneN - (todayDone ? 1 : 0);
  const b = prior - expected;
  const status = finished ? 'done' : b >= 0 ? 'on' : b >= -1 ? 'slip' : 'behind';
  const label = finished ? `FINISHED ${doneN}/${len}` : b >= 0 ? 'ON PACE' : `BEHIND ${-b}D`;
  return { kind: 'daily', dayN: span, len, doneN, todayDone, finished, status, label, ratio: expected ? prior / expected : 1 };
}

// ---------- day score + 1% compound ----------
/** share of today's habits hit — weighted so keystone habits count 5× a minor one */
export function dayScore(date) {
  let hits = 0, total = 0, wHit = 0, wAll = 0;
  for (const h of targeted()) {
    if (!h.since || h.since > date) continue;
    const w = impactOf(h);
    total++; wAll += w;
    if (dayState(h, date) === 'hit') { hits++; wHit += w; }
  }
  for (const c of activeChallenges()) {
    if (c.start > date) continue;
    if (c.kind === 'daily' && diffDays(c.start, date) >= (c.length || 30)) continue;
    total++; wAll += 3;
    if (challengeHit(c, date)) { hits++; wHit += 3; }
  }
  return { hits, total, score: wAll ? wHit / wAll : 0 };
}

export function dayFactor(date) {
  const rec = S.days[date];
  if (!rec) return 1;
  const { score } = dayScore(date);
  let f = score >= CONFIG.fullDay ? 1.01 : score >= CONFIG.halfDay ? 1.005 : 1;
  if (rec.edge?.done) f *= CONFIG.edgeBonus;
  return f;
}

export function compound() {
  const si = seasonInfo(), t = today();
  let v = 1; const series = [], factors = [];
  for (let d = si.start; d <= t; d = addDays(d, 1)) {
    if (d === t && !S.days[t]?.nDone) break; // today counts once the night check-in is locked
    const f = dayFactor(d);
    v *= f; factors.push(f);
    series.push({ date: d, v, ideal: Math.pow(1.01, series.length + 1) });
  }
  const n = series.length;
  const earned = Math.log(v) / Math.log(1.01);
  const diff = earned - n;
  const recent = factors.slice(-14);
  const g = recent.length ? Math.exp(avg(recent.map(Math.log))) : 1.01;
  const remaining = Math.max(0, diffDays(t, si.end));
  const projected = si.warm ? Math.pow(g, 365) : v * Math.pow(g, remaining);
  const status = n === 0 ? 'new' : diff >= 0.5 ? 'ahead' : diff >= -2 ? 'on' : diff >= -7 ? 'slip' : 'behind';
  const label = n === 0 ? 'STARTS TONIGHT' : diff >= 0.5 ? `${Math.round(diff)}D AHEAD OF 1%` : diff >= -2 ? 'ON THE 1% CURVE' : `${Math.round(-diff)}D BEHIND 1%`;
  return { value: v, ideal: Math.pow(1.01, n), n, earned, diff, series, projected, g, status, label, goal: Math.pow(1.01, 365) };
}

// ---------- milestones ----------
export function msProgress(m) {
  if (m.kind === 'checklist') {
    const n = m.steps.length; if (!n) return null;
    return m.steps.filter((s) => s.done).length / n;
  }
  const cur = m.log?.length ? m.log[m.log.length - 1].value : Number(m.startVal || 0);
  const span = Number(m.goal) - Number(m.startVal || 0);
  return span ? clamp((cur - Number(m.startVal || 0)) / span, 0, 1) : 0;
}
export const msCurrent = (m) => (m.log?.length ? m.log[m.log.length - 1].value : Number(m.startVal || 0));

export function msPace(m) {
  const t = today();
  const total = Math.max(1, diffDays(m.start, m.due));
  const elapsed = clamp(diffDays(m.start, t) / total, 0, 1);
  const pct = msProgress(m);
  const daysLeft = diffDays(t, m.due);
  if (pct == null) return { status: 'empty', label: 'ADD STEPS', pct: 0, elapsed, daysLeft };
  if (pct >= 1) return { status: 'done', label: 'COMPLETE', pct, elapsed, daysLeft };
  if (daysLeft < 0) return { status: 'behind', label: 'OVERDUE', pct, elapsed, daysLeft };
  const delta = Math.round((pct - elapsed) * total);
  const tol = Math.max(2, Math.round(total * 0.03));
  const status = delta > tol ? 'ahead' : delta >= -tol ? 'on' : delta >= -tol * 4 ? 'slip' : 'behind';
  const label = status === 'ahead' ? `AHEAD ${delta}D` : status === 'on' ? 'ON PACE' : `BEHIND ${-delta}D`;
  return { status, label, pct, elapsed, delta, daysLeft };
}

// ---------- overall ----------
export function overall() {
  const parts = [], weights = []; // weighted by impact; milestones + challenges count as MEDIUM (3)
  const add = (v, w = 3) => { parts.push(v); weights.push(w); };
  for (const h of targeted()) { const p = habitPace(h); if (p.ratio != null && p.status !== 'cal') add(clamp(p.ratio, 0, 1), impactOf(h)); }
  if (!parts.length) return { score: null, status: 'new', label: 'GETTING STARTED' }; // need ~3 days of habit data first
  for (const m of S.milestones) {
    const p = msPace(m);
    if (p.status === 'done') add(1);
    else if (p.status !== 'empty' && p.elapsed > 0.03) add(clamp(p.pct / p.elapsed, 0, 1));
  }
  for (const c of activeChallenges()) { const p = chPace(c); if (p.kind === 'ramp' ? p.expected > p.todayTarget : p.dayN > 1) add(clamp(p.ratio, 0, 1)); }
  if (!parts.length) return { score: null, status: 'new', label: 'GETTING STARTED' };
  const score = (sum(parts.map((v, i) => v * weights[i])) / sum(weights)) * 100;
  const status = score >= 90 ? 'on' : score >= 75 ? 'slip' : 'behind';
  return { score, status, label: { on: 'ON TRACK', slip: 'SLIPPING', behind: 'BEHIND' }[status] };
}

// ---------- focus ----------
export function focusInfo() {
  const f = S.settings.focus;
  const h = f && S.habits.find((x) => x.id === f.habitId);
  if (!h) return null;
  const t = today();
  const dayN = diffDays(f.start, t) + 1;
  const first = addDays(f.start, Math.max(0, dayN - CONFIG.focusDays));
  const cells = [];
  for (let i = 0; i < CONFIG.focusDays; i++) { const d = addDays(first, i); cells.push({ date: d, st: dayState(h, d) }); }
  const hits = cells.filter((c) => c.st === 'hit').length;
  const ready = dayN >= CONFIG.focusDays && hits >= CONFIG.focusHits;
  const next = S.settings.queue.map((id) => S.habits.find((x) => x.id === id)).find(Boolean) || null;
  return { h, dayN, cells, hits, ready, next, auto: clamp(dayN / CONFIG.automatic, 0, 1), needed: Math.max(0, CONFIG.focusHits - hits) };
}

export function setFocus(id) {
  const t = today();
  const s = S.settings;
  const prev = S.habits.find((x) => x.id === s.focus?.habitId);
  if (prev && prev.status === 'focus') prev.status = 'active';
  const h = S.habits.find((x) => x.id === id);
  if (!h) { s.focus = null; return; }
  if (!LIVE.includes(h.status) || !h.since) h.since = t;
  h.status = 'focus';
  s.queue = s.queue.filter((q) => q !== id);
  s.focus = { habitId: id, start: t };
}

export function graduate() {
  const s = S.settings;
  const cur = S.habits.find((x) => x.id === s.focus?.habitId);
  if (cur) cur.status = 'built';
  const nextId = s.queue[0];
  s.focus = null;
  if (nextId) setFocus(nextId);
}

// ---------- week ----------
export function weekSummary(ws) {
  const t = today();
  const days = [];
  for (let i = 0; i < 7; i++) { const d = addDays(ws, i); if (d <= t) days.push(d); }
  const rows = [];
  for (const h of tracked()) {
    const vals = days.map((d) => getVal(h, d));
    const nums = vals.filter((v) => v != null && v !== '');
    let value = null;
    switch (h.type) {
      case 'time': { const m = nums.map(toMin).filter((x) => x != null); if (m.length) value = `avg ${fmtTime(`${String(Math.floor(avg(m) / 60)).padStart(2, '0')}:${String(Math.round(avg(m) % 60)).padStart(2, '0')}`)}`; break; }
      case 'sleep': if (nums.length) value = `avg ${fmtNum(avg(nums.map(Number)), 1)}h`; break;
      case 'duration': if (nums.length) value = `avg ${fmtDur(avg(nums.map(Number)))}`; break;
      case 'number': if (nums.length) value = `avg ${fmtNum(avg(nums.map(Number)))}`; break;
      case 'count': if (nums.length) value = `${fmtNum(sum(nums.map(Number)))} total`; break;
      case 'slider': if (nums.length) value = `avg ${fmtNum(avg(nums.map(Number)), 1)}`; break;
      case 'activity': { const a = nums.filter((v) => v.type || v.min); if (a.length) value = `${a.length} days · ${fmtDur(sum(a.map((v) => v.min || 0)))}`; break; }
      case 'text': continue;
      default: break;
    }
    let hits = null;
    if (h.target) { const live = days.filter((d) => h.since && d >= h.since); hits = live.length ? `${live.filter((d) => dayState(h, d) === 'hit').length}/${live.length}` : null; }
    rows.push({ h, value, hits });
  }
  const edges = days.filter((d) => S.days[d]?.edge?.done).length;
  const checkins = days.filter((d) => S.days[d]).length;
  const scores = days.filter((d) => S.days[d]).map((d) => dayScore(d).score);
  const ch = activeChallenges().map((c) => ({ c, total: sum(days.map((d) => (isReps(c) ? chDone(c, d) : chDone(c, d) ? 1 : 0))) }));
  const notes = days.map((d) => ({ d, n: S.days[d]?.v?.note })).filter((x) => x.n);
  return { days, rows, edges, checkins, avgScore: scores.length ? avg(scores) : null, ch, notes, factor: days.reduce((f, d) => f * dayFactor(d), 1) };
}

export const currentWeek = () => weekStart(today());
