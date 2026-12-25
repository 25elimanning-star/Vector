// ============================================================
//  STORAGE — everything lives in IndexedDB on your phone.
//  Data has a version number (SCHEMA). When the app's code is updated,
//  MIGRATIONS upgrade old data step by step. Nothing is ever wiped.
// ============================================================
import { SCHEMA, makeDefaults, IMPACT, RAMP, SPLIT, MOVE } from './defaults.js';
import { today } from './util.js';

const DB_NAME = 'vector-tracker';
const META_KEYS = ['settings', 'identity', 'habits', 'milestones', 'challenges'];
let db;

/** The whole app state, kept in memory. Change it, then call a save function. */
export const S = { settings: null, identity: [], habits: [], milestones: [], challenges: [], days: {}, weeks: {} };

function open() {
  return new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
      if (!d.objectStoreNames.contains('days')) d.createObjectStore('days', { keyPath: 'date' });
      if (!d.objectStoreNames.contains('weeks')) d.createObjectStore('weeks', { keyPath: 'week' });
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}

const tx = (store, mode = 'readonly') => db.transaction(store, mode).objectStore(store);
const done = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
const all = (store) => done(tx(store).getAll());

// ---------- Migrations: add a function here when the data format changes ----------
// Each takes the full data object at version N and returns it at version N+1.
const MIGRATIONS = {
  // v1 → v2: every habit gets an impact rank (5 = keystone … 1 = minor) and a "why"
  1: (data) => {
    (data.habits || []).forEach((h) => {
      if (h.impact == null) h.impact = IMPACT[h.id]?.[0] ?? 3;
      if (h.why == null) h.why = IMPACT[h.id]?.[1] ?? '';
      if (h.ramp === undefined && RAMP[h.id]) h.ramp = { from: null, ...RAMP[h.id], start: null };
    });
    // the Legs / Push / Pull split replaces day-count push-ups as the default strength challenge
    if (!(data.challenges || []).some((c) => c.id === 'ppl')) data.challenges = [{ ...structuredClone(SPLIT), enabled: false, start: null }, ...(data.challenges || [])];
    return data;
  },
  // v2 → v3: steps → miles walked/ran (old steps converted at 2,100 steps a mile); the 5K goal moves to the end of the year
  2: (data) => {
    const hs = data.habits || [];
    const i = hs.findIndex((h) => h.id === 'steps');
    if (!hs.some((h) => h.id === 'move')) {
      const t = today();
      const mv = { private: false, nick: '', since: t, created: t, ...structuredClone(MOVE), impact: IMPACT.move[0], why: IMPACT.move[1], ramp: { from: null, ...RAMP.move, start: null } };
      if (i >= 0) { mv.since = hs[i].since || t; mv.status = hs[i].status === 'focus' ? 'focus' : 'active'; hs.splice(i, 1, mv); } else hs.push(mv);
    } else if (i >= 0) hs.splice(i, 1);
    for (const d of data.days || []) {
      const st = d.v?.steps;
      if (st != null) { if (d.v.move == null && Number(st) > 0) d.v.move = Math.round((Number(st) / 2100) * 10) / 10; delete d.v.steps; d.dirty = true; }
    }
    if (data.settings?.queue) data.settings.queue = data.settings.queue.filter((x) => x !== 'steps');
    const fk = (data.milestones || []).find((m) => m.id === '5k');
    if (fk) { fk.name = 'Run a 5K without stopping'; if (fk.due < '2027-12-31') fk.due = '2027-12-31'; }
    return data;
  },
  // v3 → v4: emoji/symbol icons become drawn icon names
  3: (data) => {
    const SYM = { '☀': 'sun', '☾': 'moon', '◎': 'list', '⚡': 'bolt', '➶': 'run', '⬡': 'run', '◈': 'pan', '▣': 'phone', '◆': 'lock', '◐': 'bed', '◉': 'pulse', '✎': 'pen', '◷': 'timer', '∿': 'stretch', '✆': 'chat', '✦': 'spark', '▲': 'build', '↻': 'flip', '◇': 'flag', '•': 'dot' };
    const fix = (x, def) => { if (!/^[a-z]+$/.test(x.icon || '')) x.icon = SYM[x.icon] || def; };
    (data.habits || []).forEach((h) => fix(h, 'dot'));
    (data.milestones || []).forEach((m) => fix(m, 'flag'));
    return data;
  },
  // v4 → v5: no writing for now. The note is paused (old notes are kept) and "write my top 3" becomes a look
  4: (data) => {
    const note = (data.habits || []).find((h) => h.id === 'note');
    if (note && note.status === 'active') note.status = 'paused';
    const r5 = (data.habits || []).find((h) => h.id === 'routine')?.items?.find((i) => i.id === 'r5');
    if (r5 && r5.text === 'Write my top 3 for today') r5.text = 'Look over today\'s list';
    return data;
  },
  // v5 → v6: two vague items go away. Logged days are untouched
  5: (data) => {
    const phys = (data.habits || []).find((h) => h.id === 'physical');
    if (phys && phys.status !== 'queued') phys.status = 'paused';
    if (data.settings.focus?.habitId === 'physical') data.settings.focus = null;
    const rt = (data.habits || []).find((h) => h.id === 'routine');
    if (rt?.items) rt.items = rt.items.filter((i) => !(i.id === 'r5' && (i.text === 'Look over today\'s list' || /\btop\s*\d/i.test(i.text))));
    return data;
  },
};

export function migrate(data) {
  let v = data.settings?.schema ?? 1;
  while (v < SCHEMA) {
    const step = MIGRATIONS[v];
    if (step) data = step(data);
    v++;
    data.settings.schema = v;
  }
  // Fill in any settings added after this data was created, without touching existing values.
  const fresh = makeDefaults();
  data.settings = { ...fresh.settings, ...data.settings };
  return data;
}

export async function load() {
  if (!db) db = await open();
  const meta = {};
  for (const k of META_KEYS) meta[k] = await done(tx('meta').get(k));
  if (!meta.settings) {
    Object.assign(meta, makeDefaults());
    await saveAllMeta(meta);
  }
  const days = await all('days');
  const weeks = await all('weeks');
  const before = meta.settings.schema;
  const data = migrate({ ...meta, days, weeks });
  Object.assign(S, data);
  S.days = Object.fromEntries((data.days || []).map((d) => [d.date, d]));
  S.weeks = Object.fromEntries((data.weeks || []).map((w) => [w.week, w]));
  if (before !== S.settings.schema) {
    await saveAllMeta(S);
    const fixed = (data.days || []).filter((d) => d.dirty);
    if (fixed.length) { const t = db.transaction('days', 'readwrite'); for (const d of fixed) { delete d.dirty; t.objectStore('days').put(structuredClone(d)); } await new Promise((r) => { t.oncomplete = r; }); }
  }
  // Ask the browser to keep this data even when storage is tight.
  try { navigator.storage?.persist?.(); } catch (e) { /* ok */ }
  return S;
}

async function saveAllMeta(src) {
  const t = db.transaction('meta', 'readwrite');
  for (const k of META_KEYS) t.objectStore('meta').put(structuredClone(src[k]), k);
  return new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
}

export const saveMeta = (key) => { ping(); return done(tx('meta', 'readwrite').put(structuredClone(S[key]), key)); };

/** Get (or create) today's / any date's record */
export function day(date, create = true) {
  if (!S.days[date] && create) S.days[date] = { date, v: {}, ch: {}, edge: null, mDone: null, nDone: null };
  return S.days[date];
}

// lets the wallpaper sync know something changed
let changed = null;
export const onChange = (f) => { changed = f; };
const ping = () => { try { changed?.(); } catch (e) { /* never block a save */ } };

const dayTimers = {};
const writeDay = (date) => { delete dayTimers[date]; const rec = S.days[date]; ping(); if (rec) return done(tx('days', 'readwrite').put(structuredClone(rec))); };
export function saveDay(date) {
  clearTimeout(dayTimers[date]);
  dayTimers[date] = setTimeout(() => writeDay(date), 250);
}
/** write anything still waiting (called when the app goes to the background) */
export function flush() { for (const d of Object.keys(dayTimers)) { clearTimeout(dayTimers[d]); writeDay(d); } }
export const saveWeek = (w) => { ping(); return done(tx('weeks', 'readwrite').put(structuredClone(S.weeks[w]))); };

// ---------- Backup ----------
export function exportJSON() {
  return JSON.stringify({
    app: 'vector-tracker', schema: S.settings.schema, exportedAt: new Date().toISOString(),
    settings: S.settings, identity: S.identity, habits: S.habits, milestones: S.milestones, challenges: S.challenges,
    days: Object.values(S.days), weeks: Object.values(S.weeks),
  }, null, 1);
}

export async function importJSON(text) {
  const data = JSON.parse(text);
  if (data.app !== 'vector-tracker' || !data.settings) throw new Error('This file is not a VECTOR backup.');
  if ((data.settings.schema || 1) > SCHEMA) throw new Error('This backup is from a newer version of the app. Update the app first.');
  const m = migrate(data);
  const t = db.transaction(['meta', 'days', 'weeks'], 'readwrite');
  t.objectStore('days').clear();
  t.objectStore('weeks').clear();
  for (const k of META_KEYS) t.objectStore('meta').put(m[k], k);
  for (const d of m.days || []) t.objectStore('days').put(d);
  for (const w of m.weeks || []) t.objectStore('weeks').put(w);
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); });
  await load();
}

export async function eraseAll() {
  db?.close(); db = null;
  await new Promise((res) => { const q = indexedDB.deleteDatabase(DB_NAME); q.onsuccess = q.onerror = q.onblocked = res; });
}

export async function markBackedUp() { S.settings.lastBackup = today(); await saveMeta('settings'); }
