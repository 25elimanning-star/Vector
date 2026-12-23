// THE TALLY — adds up everything you've logged and turns it into real-world comparisons.
// All assumptions are listed here so you can change them.
import { S } from './db.js';
import { today, addDays, toMin, fmtNum } from './util.js';
import * as L from './logic.js';

export const ASSUME = {
  stepsPerMile: 2100,     // average adult stride
  pullupRiseM: 0.55,      // how far you lift yourself per pull-up (meters)
  mealSaved: 10,          // $ saved per home-cooked meal vs takeout
};

// [plural, singular goal, size]
const DIST = [ // miles
  ['laps of a running track', 'a track lap', 0.25], ['Golden Gate Bridges', 'the Golden Gate Bridge', 1.7], ['5Ks', 'a 5K', 3.1],
  ['half marathons', 'a half marathon', 13.1], ['English Channel crossings', 'the English Channel', 21], ['marathons', 'a marathon', 26.2],
  ['trips from LA to Las Vegas', 'LA → Las Vegas', 270], ['walks the length of Florida', 'the length of Florida', 447],
  ['trips across the USA', 'coast to coast', 2800],
];
const TIME = [ // hours
  ['movies', 'a movie', 2], ['novels read cover to cover', 'a novel', 7], ['8-hour workdays', 'a workday', 8], ['full days awake', 'a full day awake', 16],
  ['full-time work weeks', 'a full work week', 40], ['3-credit college courses of class time', 'a whole college course', 45],
];
const HEIGHT = [ // meters
  ['two-story houses', 'a house', 6], ['Statues of Liberty', 'the Statue of Liberty', 93], ['Eiffel Towers', 'the Eiffel Tower', 330],
  ['Empire State Buildings', 'the Empire State Building', 443], ['Burj Khalifas', 'the Burj Khalifa', 828], ['Mount Everests', 'Mount Everest', 8849],
];

/** "≈ 2.4 marathons": the biggest comparison you've passed at least once */
export function equiv(value, table) {
  if (!value || value <= 0) return null;
  const fits = table.filter(([, , u]) => value / u >= 1).sort((a, b) => b[2] - a[2]);
  const [name, , unit] = fits[0] || table.slice().sort((a, b) => a[2] - b[2])[0];
  const r = value / unit;
  const num = r >= 10 ? Math.round(r) : r >= 1 ? r.toFixed(1).replace(/\.0$/, '') : r.toFixed(2);
  return `≈ ${num} ${name}`;
}
const nextGoal = (value, table, fmtU) => {
  // the next landmark you haven't passed even once (or the next whole multiple of the biggest you have)
  const up = table.filter(([, , u]) => u > value).sort((a, b) => a[2] - b[2])[0];
  return up ? `${fmtU(up[2] - value)} to go: ${up[1]}` : null;
};

const H = (id) => S.habits.find((h) => h.id === id);

/** totals for a date range (inclusive); scope 'all' starts at the first day you installed */
export function tally(scope = 'all') {
  const t = today();
  const start = scope === 'season' ? S.settings.seasonStart : S.settings.warmupStart || S.settings.created;
  const base = S.settings.baseline || {};
  const out = { days: 0, checkins: 0, hits: 0, perfect: 0, edges: 0, miles: 0, mileDays: 0, activeMin: 0, meals: 0,
    screenSaved: 0, screenDays: 0, earlier: 0, wakeDays: 0, sleep8: 0, reps: {}, start };
  if (start > t) return out;

  const move = H('move'), phys = H('physical'), cook = H('cook'), screen = H('screen'), wake = H('wake');
  const sleep = S.habits.find((h) => h.type === 'sleep');
  const tgt = L.targeted();

  for (let d = start; d <= t; d = addDays(d, 1)) {
    const r = S.days[d];
    if (!r) continue;
    out.days++;
    out.checkins += (r.mDone ? 1 : 0) + (r.nDone ? 1 : 0);
    if (r.edge?.done) out.edges++;
    const hitN = tgt.filter((h) => L.isHit(h, L.getVal(h, d), d)).length;
    out.hits += hitN;
    if (tgt.length && hitN === tgt.length) out.perfect++;
    const v = r.v || {};
    if (move && v.move != null && !isNaN(Number(v.move))) { out.miles += Number(v.move); out.mileDays++; }
    if (phys && v.physical) out.activeMin += Number(v.physical.min || 0);
    if (cook && v.cook != null) out.meals += Number(v.cook) || 0;
    if (screen && v.screen != null && base.screen) { out.screenSaved += Math.max(0, base.screen - Number(v.screen)); out.screenDays++; }
    if (wake && v.wake && base.wake) { out.earlier += Math.max(0, toMin(base.wake) - toMin(v.wake)); out.wakeDays++; }
    if (sleep) { const s = L.sleepHours(sleep, d); if (s != null && s >= 8) out.sleep8++; }
    // challenge reps, split by exercise for the legs/push/pull rotation
    for (const c of S.challenges) {
      const n = r.ch?.[c.id];
      if (typeof n !== 'number' || !n) continue;
      const p = L.chPart(c, d);
      const key = p ? p.name : c.name;
      const rec = out.reps[key] || (out.reps[key] = { name: key, day: p?.day || null, unit: p?.unit || c.unit, total: 0, best: 0 });
      rec.total += n; rec.best = Math.max(rec.best, n);
    }
  }
  return out;
}

/** the cards shown in the tally, biggest wins first */
export function tallyCards(scope = 'all') {
  const o = tally(scope);
  const cards = [];
  const mi = o.miles;
  if (o.mileDays) cards.push({ k: 'walk', icon: 'run', big: mi >= 10 ? Math.round(mi) : Number(mi.toFixed(1)), dp: mi >= 10 ? 0 : 1, unit: 'MILES WALKED + RAN',
    sub: `across ${o.mileDays} day${o.mileDays === 1 ? '' : 's'}`, eq: equiv(mi, DIST), next: nextGoal(mi, DIST, (x) => `${x >= 10 ? Math.round(x) : x.toFixed(1)} mi`) });
  if (o.screenDays) {
    const h = o.screenSaved / 60;
    cards.push({ k: 'screen', icon: 'phone', big: Number(h.toFixed(1)), dp: 1, unit: 'HOURS TAKEN BACK FROM YOUR PHONE',
      sub: `vs your old ${Math.round((S.settings.baseline?.screen || 0) / 60)}h a day`, eq: equiv(h, TIME), next: nextGoal(h, TIME, (x) => `${x.toFixed(1)}h`) });
  }
  if (o.wakeDays) {
    const h = o.earlier / 60;
    cards.push({ k: 'morning', icon: 'sun', big: Number(h.toFixed(1)), dp: 1, unit: 'EXTRA HOURS OF MORNING',
      sub: `vs getting up at ${S.settings.baseline?.wake ? fmtHM(S.settings.baseline.wake) : '--'}`, eq: equiv(h, TIME), next: nextGoal(h, TIME, (x) => `${x.toFixed(1)}h`) });
  }
  Object.values(o.reps).forEach((r) => {
    const isPull = /pull|chin/i.test(r.name);
    const m = r.total * ASSUME.pullupRiseM;
    cards.push({ k: 'reps-' + r.name, icon: r.day === 'LEGS' ? 'down' : r.day === 'PULL' ? 'up' : 'lift', big: r.total, dp: 0, unit: `${r.name.toUpperCase()} DONE`,
      sub: `best day ${r.best} ${r.unit}`,
      eq: isPull ? `You've lifted yourself ${Math.round(m)} m ${equiv(m, HEIGHT)}` : r.total >= 100 ? `≈ ${Math.floor(r.total / 20)} sets of 20` : null,
      next: isPull ? nextGoal(m, HEIGHT, (x) => `${Math.ceil(x / ASSUME.pullupRiseM)} pull-ups`) : null });
  });
  if (o.activeMin) cards.push({ k: 'active', icon: 'bolt', big: Number((o.activeMin / 60).toFixed(1)), dp: 1, unit: 'HOURS ACTIVE', sub: `${o.activeMin} minutes`, eq: equiv(o.activeMin / 60, TIME) });
  if (o.meals) cards.push({ k: 'cook', icon: 'pan', big: o.meals, dp: 0, unit: 'MEALS COOKED', sub: `≈ $${fmtNum(o.meals * ASSUME.mealSaved)} kept vs takeout`, eq: null });
  if (o.sleep8) cards.push({ k: 'sleep', icon: 'moon', big: o.sleep8, dp: 0, unit: 'NIGHTS OF 8H+ SLEEP', sub: null, eq: null });
  return { o, cards };
}

const fmtHM = (hm) => { const m = toMin(hm); const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
