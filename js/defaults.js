// ============================================================
//  STARTING DATA — only used the very first time the app opens.
//  After that, change everything inside the app (Settings tab).
// ============================================================
import { today, parse, ymd } from './util.js';

export const SCHEMA = 5; // data format version (see db.js migrations)

// How much each starting habit moves the needle (5 = keystone … 1 = minor), and why.
// Change these per habit in the app: SYSTEM → Habits → Impact.
export const IMPACT = {
  wake: [5, 'Anchors your body clock. Sleep, energy and your whole morning depend on it.'],
  sleep: [5, 'Drives mood, focus, willpower, recovery and learning. Almost every other habit gets easier when this is right.'],
  physical: [5, 'One of the best-supported habits for mood, health and confidence. It also builds toward the backflip and 5K.'],
  reach: [4, 'Close relationships are one of the strongest predictors of long-term happiness. This directly builds "a good friend and family member."'],
  build: [4, 'Small daily reps compound into skills and income. This is your long game.'],
  screen: [4, 'Every hour you take back from your phone goes into the habits above.'],
  personal: [4, 'Your call. Set the impact that fits.'],
  routine: [3, 'A strong first 20 minutes, with daylight that helps your body clock.'],
  cook: [3, 'Better food, money saved, more independence.'],
  move: [4, 'Walking and running build the base for your 5K, and they help sleep and mood.'],
  mobility: [2, 'Prevents stiffness and injury and supports the backflip work, but it is a smaller lever.'],
  tidy: [2, 'A clear space lowers friction, but it is a small lever.'],
  tvtimer: [1, 'Mostly helps sleep. It works better as one item in a wind-down checklist than as its own habit.'],
};
export const IMPACT_LABEL = { 5: 'KEYSTONE', 4: 'HIGH', 3: 'MEDIUM', 2: 'LOW', 1: 'MINOR' };

// Gradual paths: how many days to go from where you are now to the full goal.
// Number habits start from your first logged value. Checkbox habits start at `from` days a week.
export const RAMP = {
  wake: { days: 14, from: '13:00' }, sleep: { days: 14 }, // body clock: full goal within 2 weeks, from a 1pm start
  move: { days: 90, from: 0.5 }, screen: { days: 180, from: 480 },        // slow burns
  routine: { days: 21, from: 4 }, cook: { days: 45, from: 3 },
  reach: { days: 60, from: 2 }, build: { days: 90, from: 3 },
  mobility: { days: 30, from: 3 }, tidy: { days: 30, from: 3 },
};

// Walk or run: replaces steps (hard to measure). Log miles from your phone's Health app or a map.
export const MOVE = { id: 'move', name: 'Walk or run', icon: 'run', slot: 'night', type: 'number', unit: 'mi', status: 'active',
  target: { op: '>=', value: 2, perWeek: 5 }, cue: 'After class, I walk the long way home or go for my run.', tiny: 'Walk 10 minutes. That is about half a mile.' };
// Run days for the 5K plan (0 = Sun … 6 = Sat)
export const RUN_DAYS = [1, 3, 5];

// Rotating strength split: legs → push → pull. Each exercise's target rises a little every time its day comes back.
// Done in sets through the day. Everything here is editable in SYSTEM → Challenges.
export const SPLIT = {
  id: 'ppl', name: 'Legs / Push / Pull', kind: 'split', unit: 'reps', mult: 1, enabled: true,
  about: 'One muscle group a day on a 3-day rotation, so each gets 2 days to recover. Each round adds a few reps. Do them in sets across the day.',
  parts: [
    { day: 'LEGS', name: 'Bodyweight squats', unit: 'reps', base: 60, inc: 3, cap: 200, sets: [10, 20, 30],
      tip: 'Slow and deep. Once 100+ feels easy, switch to split squats and cut the number in half.' },
    { day: 'PUSH', name: 'Push-ups', unit: 'reps', base: 40, inc: 2, cap: 150, sets: [5, 10, 20],
      tip: 'Full range, chest to the floor. Stop each set 1–2 reps before failure.' },
    { day: 'PULL', name: 'Pull-ups', unit: 'reps', base: 40, inc: 1, cap: 100, sets: [5, 8, 10],
      tip: 'Start with one strong set (~16), then fill the rest in sets of 5–8 through the day. Stop 1–2 reps short of failure.' },
  ],
};

function nextSeasonStart(t) {
  const d = parse(t);
  // In December, the real season starts next Jan 1 and the rest of December is a warm-up.
  if (d.getMonth() === 11) return `${d.getFullYear() + 1}-01-01`;
  return t;
}

export function makeDefaults() {
  const t = today();
  const seasonStart = nextSeasonStart(t);

  const settings = {
    schema: SCHEMA,
    appName: 'VECTOR',
    created: t,
    warmupStart: t,
    seasonStart,
    sound: true,
    motion: 'full', // 'full' | 'calm'
    hidePrivate: true,
    edgeOn: true,
    edgeLevel: 'slight', // 'slight' | 'bold'
    lastBackup: null,
    focus: { habitId: 'wake', start: t },
    queue: ['reach', 'build', 'mobility', 'tidy', 'tvtimer'], // ordered by impact
    morningEnds: 15, // check-in switches to "night" at 3pm
    lastBootDay: null,
    // where you were BEFORE starting. Used for paths and the "time saved" totals. Edit in SYSTEM.
    baseline: { wake: '13:00', bed: '01:00', screen: 480 },
  };

  const identity = [
    { id: 'i1', text: 'A man people can look up to and rely on' },
    { id: 'i2', text: 'A good friend and family member' },
    { id: 'i3', text: 'Someone who values himself' },
  ];

  // type: check | time | sleep | checklist | number | count | slider | duration | activity | text
  // target: { op: '>=' | '<=' | 'between', value, value2, perWeek }   (null = just a log, no target)
  // status: focus | active | built | queued | paused
  const H = (o) => ({ private: false, nick: '', icon: '', cue: '', tiny: '', since: t, created: t, ...o });
  const habits = [
    H({ id: 'wake', name: 'Wake at the same time (7–8am)', icon: 'sun', slot: 'morning', type: 'time', status: 'focus',
      target: { op: 'between', value: '07:00', value2: '08:00', perWeek: 6 },
      cue: 'When my alarm goes off, I put both feet on the floor and open the blinds.', tiny: 'Out of bed within 5 minutes of the alarm.' }),
    H({ id: 'sleep', name: '8 hours of sleep', icon: 'moon', slot: 'morning', type: 'sleep', status: 'active',
      target: { op: '>=', value: 8, perWeek: 5 },
      cue: 'When the TV timer is set, the phone goes on the charger across the room.', tiny: 'In bed 8.5 hours before my alarm.' }),
    H({ id: 'routine', name: 'Morning routine done', icon: 'list', slot: 'morning', type: 'checklist', status: 'active',
      items: [
        { id: 'r1', text: 'Make bed' },
        { id: 'r2', text: 'Big glass of water' },
        { id: 'r3', text: 'Brush teeth + wash face' },
        { id: 'r4', text: '5 min of daylight outside' },
        { id: 'r5', text: 'Look over today\'s list' },
      ],
      target: { perWeek: 6 }, cue: 'After my feet hit the floor, I make my bed first.', tiny: 'Make bed + water.' }),
    H({ id: 'physical', name: 'Do something physical', icon: 'bolt', slot: 'night', type: 'activity', status: 'active',
      options: ['Gym', 'Bouldering', 'Walk', 'Run', 'Push-ups', 'Sport', 'Other'],
      target: { op: '>=', value: 1, perWeek: 6 }, cue: 'After class, I go straight to my activity before going home.', tiny: '10-minute walk counts.' }),
    H(MOVE),
    H({ id: 'cook', name: 'Cook my own meals', icon: 'pan', slot: 'night', type: 'count', min: 0, max: 3, unit: 'meals', status: 'active',
      target: { op: '>=', value: 1, perWeek: 5 }, cue: 'On Sunday, I pick 3 easy meals and buy what I need.', tiny: 'Make one simple meal.' }),
    H({ id: 'screen', name: 'Screen time under target', icon: 'phone', slot: 'night', type: 'duration', status: 'active',
      target: { op: '<=', value: 240, perWeek: 5 }, cue: 'When I open my phone with no reason, I put it face down.', tiny: 'No phone during meals.' }),
    H({ id: 'personal', name: 'Personal streak goal', nick: 'Project X', icon: 'lock', private: true, slot: 'night', type: 'check', status: 'active',
      target: { perWeek: 7 }, cue: 'Edit this in Settings → Habits. Only you can see the real name.', tiny: '' }),
    H({ id: 'bedtime', name: 'Bedtime', icon: 'bed', slot: 'night', type: 'time', status: 'active', target: null }),
    H({ id: 'energy', name: 'Energy / mood', icon: 'pulse', slot: 'night', type: 'slider', min: 1, max: 10, step: 1,
      minLabel: 'Drained', maxLabel: 'Unstoppable', status: 'active', target: null }),
    H({ id: 'note', name: 'One-line note', icon: 'pen', slot: 'night', type: 'text', status: 'paused', target: null }), // off for now: no writing

    // Queue: these become active one at a time through Focus mode
    H({ id: 'tvtimer', name: 'TV sleep timer set before bed', icon: 'timer', slot: 'night', type: 'check', status: 'queued',
      target: { perWeek: 6 }, cue: 'When I get into bed, I set the timer before anything else.', tiny: 'Set the timer.' }),
    H({ id: 'mobility', name: 'Mobility / stretching 10 min', icon: 'stretch', slot: 'night', type: 'check', status: 'queued',
      target: { perWeek: 5 }, cue: 'When I start a show, I stretch on the floor for the first 10 minutes.', tiny: '2 minutes of stretching.' }),
    H({ id: 'reach', name: 'Reach out to a friend or family', icon: 'chat', slot: 'night', type: 'check', status: 'queued',
      target: { perWeek: 5 }, cue: 'After lunch, I message one person I care about.', tiny: 'Send one text.' }),
    H({ id: 'tidy', name: 'Clean / tidy 10 min', icon: 'spark', slot: 'night', type: 'check', status: 'queued',
      target: { perWeek: 5 }, cue: 'When I get home, I set a 10-minute timer and tidy.', tiny: 'Put away 5 things.' }),
    H({ id: 'build', name: 'Work on making money / building', icon: 'build', slot: 'night', type: 'check', status: 'queued',
      target: { perWeek: 5 }, cue: 'After dinner, I open my project for at least 25 minutes.', tiny: 'Open the project for 5 minutes.' }),
  ];
  habits.forEach((h) => {
    if (h.status === 'queued') h.since = null;
    if (h.target) { h.impact = IMPACT[h.id]?.[0] ?? 3; h.why = IMPACT[h.id]?.[1] ?? ''; }
    if (RAMP[h.id]) h.ramp = { from: null, ...RAMP[h.id], start: null };
  });

  const milestones = [
    { id: 'backflip', name: 'Backflip on solid ground', icon: 'flip', private: false, kind: 'checklist', start: t, due: '2027-06-30',
      steps: [], created: t },
    { id: '5k', name: 'Run a 5K without stopping', icon: 'run', private: false, kind: 'checklist', start: t, due: '2027-12-31', created: t,
      steps: [
        'Run 1 min / walk 1.5 min × 8 (3 runs that week)',
        'Run 1.5 min / walk 2 min × 6',
        'Run 3 min / walk 1.5 min × 4',
        'Run 5 min / walk 2 min × 3',
        'Run 8 min / walk 3 min × 2',
        'Run 10 min / walk 2 min × 2',
        'Run 20 minutes nonstop',
        'Run 25 minutes nonstop',
        'Run 30 minutes nonstop',
        'Run a full 5K',
      ].map((text, i) => ({ id: 's' + i, text, done: null })) },
  ];

  // kind ramp: target reps for day N = base + perDay × N × mult (capped). Logged in sets.
  // kind daily: a yes/no every day for `length` days.
  const challenges = [
    { ...structuredClone(SPLIT), start: t },
    { id: 'pushups', name: 'Day-count push-ups', kind: 'ramp', unit: 'reps', base: 0, perDay: 1, mult: 1, cap: 0, sets: [5, 10, 20],
      enabled: false, start: null, about: 'Day 1 = 1 push-up, day 100 = 100. Split them into sets across the day. Extra reps bank toward your pace.' },
    { id: 'squats', name: 'Day-count squats', kind: 'ramp', unit: 'reps', base: 0, perDay: 1, mult: 1, cap: 0, sets: [10, 20, 30],
      enabled: false, start: null, about: 'Same idea as push-ups, legs edition.' },
    { id: 'plank', name: 'Plank ladder', kind: 'ramp', unit: 'sec', base: 20, perDay: 1, mult: 1, cap: 300, sets: [15, 30, 60],
      enabled: false, start: null, about: '20 seconds + 1 second per day, capped at 5 minutes. Add holds through the day.' },
    { id: 'read', name: 'Read 10 pages', kind: 'daily', length: 365, enabled: false, start: null, about: 'About 15 books a year at 10 pages a day.' },
    { id: 'cold', name: '30 days of cold finishes', kind: 'daily', length: 30, enabled: false, start: null, about: 'Last 30–60 seconds of your shower on cold.' },
    { id: 'nophone', name: 'No phone first 30 min', kind: 'daily', length: 30, enabled: false, start: null, about: 'Your first 30 minutes after waking are yours, not your feed.' },
  ];

  return { settings, identity, habits, milestones, challenges };
}
