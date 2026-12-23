// HABIT PAGE — tap any habit. Shows the gradual PATH TO GOAL (today's step, ahead/behind),
// plus hit rates, the last 28 days, a chart, and the when/then plan.
import { S, saveMeta } from '../db.js';
import { today, addDays, esc, fmtShort, fmtTime, fmtDur, toMin, fromMin, dow } from '../util.js';
import * as L from '../logic.js';
import { paceBar, cells, ICON, sc, toast, impactTag, hIcon } from '../ui.js';
import { lineChart, barChart } from '../charts.js';
import { chartFor, CHARTABLE } from './trends.js';
import { sfx } from '../sound.js';

let hid = null, back = 'home';
const LENGTHS = [14, 30, 60, 90, 180, 365];

/** the number that moves along the path (for the chart) */
function movingNum(h, tgt) {
  if (L.rampKind(h) === 'freq') return tgt.perWeek ?? 7;
  const isT = h.type === 'time';
  const N = (v) => (isT ? toMin(v) : Number(v));
  if (tgt.op === 'between') return N(h.ramp?.from) > N(h.target.value2) ? N(tgt.value2) : N(tgt.value);
  return N(tgt.value);
}
const fmtFor = (h) => {
  if (L.rampKind(h) === 'freq') return (v) => `${Math.round(v)}/7`;
  if (h.type === 'time') return (m) => fmtTime(fromMin(m)).replace(':00 ', ' ');
  if (h.type === 'duration') return (m) => fmtDur(m);
  if (h.type === 'sleep') return (v) => `${v.toFixed(1)}h`;
  if (h.type === 'activity') return (v) => `${Math.round(v)}m`;
  return (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)));
};
const hits7 = (h, d) => { let n = 0; for (let k = 0; k < 7; k++) if (L.dayState(h, addDays(d, -k)) === 'hit') n++; return n; };

/** "lights out by" suggestion that links the wake and sleep paths */
function bedtimeTip() {
  const wake = S.habits.find((x) => x.id === 'wake' && L.LIVE.includes(x.status));
  const sleep = S.habits.find((x) => x.type === 'sleep' && L.LIVE.includes(x.status) && x.target);
  if (!wake?.target || !sleep) return '';
  const tmr = addDays(today(), 1);
  const wt = L.effTarget(wake, tmr), st = L.effTarget(sleep, tmr);
  const wakeBy = wt.op === 'between' ? wt.value2 : wt.value;
  const hrs = Number(st.value || 8);
  const bed = fromMin(toMin(wakeBy) - hrs * 60 - 15); // +15 min to fall asleep
  return `<div class="tipline">${ICON.target}<span>To hit both tomorrow: wake by <b>${fmtTime(wakeBy)}</b> with <b>${hrs}h</b> sleep → <b>lights out by ${fmtTime(bed)}</b> tonight.</span></div>`;
}

function pathSection(h) {
  if (!h.target) return '';
  const kind = L.rampKind(h);
  const pi = L.pathInfo(h);
  const days = h.ramp?.days || 30;
  const chips = `<div class="chipset">${LENGTHS.map((d) => `<button class="${days === d ? 'on' : ''}" data-act="len" data-d="${d}">${d < 365 ? `${d}D` : '1 YEAR'}</button>`).join('')}</div>`;
  const baseInput = kind === 'freq'
    ? `<select class="in" id="from">${Array.from({ length: Math.max(1, (h.target.perWeek ?? 7) - 1) }, (_, i) => i + 1).map((n) => `<option value="${n}" ${n === (h.ramp?.from ?? Math.max(1, (h.target.perWeek ?? 7) - 3)) ? 'selected' : ''}>${n} days a week</option>`).join('')}</select>`
    : h.type === 'time' ? `<input class="in" type="time" id="from" value="${esc(h.ramp?.from || '')}">`
      : `<input class="in" type="number" step="any" inputmode="decimal" id="from" placeholder="${h.type === 'duration' ? 'minutes' : h.type === 'sleep' ? 'hours' : h.unit || 'value'}" value="${h.ramp?.from ?? ''}">`;

  if (pi.state === 'none' || pi.state === 'pending') {
    return `<section class="panel enter" style="--i:1">
      <div class="between"><span class="lbl">PATH TO GOAL</span><span class="st-tag cal-t">${pi.state === 'pending' ? 'WAITING FOR FIRST LOG' : 'OFF'}</span></div>
      <p class="hint">${pi.state === 'pending'
        ? `Starts automatically the first time you log this. Day 1 = wherever you are, then it steps toward <b>${esc(L.stepText(h, h.target))}</b> over ${days} days.`
        : 'No gradual path: the full goal applies every day. Add a path to build up step by step instead.'}</p>
      <div class="sub-l">HOW LONG TO REACH THE FULL GOAL</div>${chips}
      <div class="sub-l">WHERE YOU ARE NOW${kind === 'num' ? ' (OPTIONAL)' : ''}</div>
      <div class="ed-item" style="grid-template-columns:1fr auto">${baseInput}<button class="btn sm" data-act="start">START NOW</button></div>
    </section>`;
  }

  const f = fmtFor(h);
  const series = pi.steps.map((s) => ({ date: s.date, y: s.date > today() ? null : kind === 'freq' ? hits7(h, s.date) : L.numOf(h, L.getVal(h, s.date)) }));
  const guide = pi.steps.map((s) => movingNum(h, s.tgt));
  const next = pi.steps.slice(pi.idx, pi.idx + 7);
  const marks = [0.25, 0.5, 0.75, 1].map((q) => pi.steps[Math.round(q * pi.total)]);
  const fromTxt = kind === 'freq' ? `${h.ramp.from}/7 DAYS` : L.stepText(h, { ...h.target, value: h.ramp.from, value2: h.ramp.from, op: h.target.op === 'between' ? '<=' : h.target.op });
  return `<section class="panel path enter" style="--i:1">
    <div class="between"><span class="lbl">PATH TO GOAL · DAY ${Math.min(pi.idx + 1, pi.total)} / ${pi.total}</span><span class="st-tag ${sc(pi.status)}-t">${pi.state === 'complete' ? 'PATH COMPLETE' : pi.label}</span></div>
    ${pi.state === 'complete'
      ? `<div class="step-big">${esc(L.stepText(h, h.target))}</div><p class="hint">You finished the path. The full goal applies every day now.</p>`
      : `<div class="lbl" style="margin-top:12px">TODAY'S STEP</div><div class="step-big">${esc(L.stepText(h, pi.today))}</div>
        <div class="step-row"><span>TOMORROW <b>${esc(L.stepText(h, pi.tomorrow))}</b></span><span>GOAL <b>${esc(L.stepText(h, h.target))}</b> · ${fmtShort(pi.end)}</span></div>`}
    <div class="mt">${paceBar(Math.max(0, pi.reach) / pi.total, { marker: pi.idx / pi.total, status: pi.status })}</div>
    <div class="step-row"><span>START ${esc(fromTxt)}</span><span>▼ = WHERE TODAY'S STEP IS</span></div>
    ${pi.recent != null ? `<p class="hint">${kind === 'freq' ? `You hit ${pi.recent} of the last 7 days.` : `Your last few logs average <b>${esc(f(pi.recent))}</b>.`} ${pi.delta == null ? 'That\'s below where the path started, so use the tiny version to get moving.' : pi.delta > 0 ? `That's day ${pi.reach} of the path, ${pi.delta} days ahead of schedule.` : pi.delta === 0 ? 'Right on schedule.' : `That's day ${pi.reach} of the path, ${-pi.delta} days behind. Hit today's step and you're back on.`}</p>` : ''}
    <div class="mt">${lineChart(series, { fmt: f, guide, todayIdx: pi.idx })}</div>
    <div class="legend"><span><i style="background:var(--cy)"></i>you</span><span><i style="border-top:1.5px dashed var(--gold);height:0;border-radius:0"></i>path</span></div>
    ${h.id === 'wake' || h.type === 'sleep' ? bedtimeTip() : ''}
    ${pi.state === 'complete' ? '' : `<div class="sub-l" style="margin-top:16px">NEXT 7 DAYS</div>
      <div class="steps">${next.map((s, k) => `<div class="srow ${k === 0 ? 'now' : ''}"><span>${k === 0 ? 'TODAY' : k === 1 ? 'TOMORROW' : `${dow(s.date)} ${fmtShort(s.date)}`}</span><b>${esc(L.stepText(h, s.tgt))}</b></div>`).join('')}</div>
      <div class="sub-l" style="margin-top:14px">CHECKPOINTS</div>
      <div class="steps">${marks.map((s, k) => `<div class="srow ${s.date <= today() ? 'past' : ''}"><span>${['25%', '50%', '75%', 'GOAL'][k]} · ${fmtShort(s.date)}</span><b>${esc(L.stepText(h, s.tgt))}</b></div>`).join('')}</div>`}
    <details class="adj"><summary class="lbl">ADJUST PATH</summary>
      <div class="sub-l">LENGTH (KEEPS YOUR START POINT)</div>${chips}
      <div class="sub-l">RESTART FROM TODAY AT</div>
      <div class="ed-item" style="grid-template-columns:1fr auto">${baseInput}<button class="btn sm" data-act="start">RESTART</button></div>
      <button class="btn danger sm mt" data-act="remove">REMOVE PATH (FULL GOAL NOW)</button>
    </details>
  </section>`;
}

function needText(h, p) {
  const per = L.effTarget(h, today()).perWeek ?? 7;
  const got = p.r7.hits;
  if (got >= per) return `You hit ${got} of the last 7 days, at or above your ${per}/7 target. Keep it there.`;
  return `You need ${per - got} more hit${per - got > 1 ? 's' : ''} in a 7-day stretch to be on target (${per}/7). Use the tiny version on hard days.`;
}

export function render(ctx, params = {}) {
  if (params.id) { hid = params.id; back = params.back || 'home'; }
  const h = S.habits.find((x) => x.id === hid);
  if (!h) return { html: '<p class="hint">Habit not found.</p>', mount() {} };
  const t = today();
  const p = h.target ? L.habitPace(h) : null;
  const ch = L.habitChain(h);
  const list = Array.from({ length: 28 }, (_, i) => { const d = addDays(t, i - 27); return { date: d, st: L.dayState(h, d) }; });
  const c = CHARTABLE.includes(h.type) ? chartFor(h, 30) : null;

  const html = `
  <header class="top"><button class="icon-btn back" data-act="back" aria-label="Back">${ICON.left}</button><span class="date-chip">${esc(L.targetText(h, t))}</span></header>
  <section class="hhead enter" style="--i:0">
    <div class="hico">${hIcon(h)}</div>
    <h1>${esc(L.nameOf(h))}</h1>
    <div class="flex" style="flex-wrap:wrap;justify-content:center">${h.target ? impactTag(h) : ''}<span class="stag ${h.status}">${h.status.toUpperCase()}</span>${ch.count ? `<span class="streak ${ch.cracked ? 'cr' : ''}">${ICON.flame}${ch.count}</span>` : ''}</div>
    ${h.why ? `<p class="why center">${esc(h.why)}</p>` : ''}
  </section>
  ${pathSection(h)}
  ${p ? `<section class="panel enter" style="--i:2">
    <div class="between"><span class="lbl">HIT RATE · LINE = ${Math.round(p.target * 100)}% TARGET</span><span class="st-tag ${sc(p.status)}-t">${p.label}</span></div>
    <div class="mt">${paceBar(p.fill, { status: p.status, target: p.target })}</div>
    <div class="stats">
      <div class="stat"><div class="lbl">7 DAYS</div><div class="v">${p.r7 ? `${p.r7.hits}/${p.r7.cnt}` : '--'}</div></div>
      <div class="stat"><div class="lbl">30 DAYS</div><div class="v">${p.r30 ? `${Math.round(p.r30.rate * 100)}%` : '--'}</div></div>
      <div class="stat"><div class="lbl">CHAIN</div><div class="v">${ch.count}${ch.cracked ? '*' : ''}</div></div>
    </div>
    ${p.r7 && p.r7.cnt >= 7 ? `<p class="hint">${needText(h, p)}</p>` : ''}
  </section>` : ''}
  <section class="panel enter" style="--i:2"><div class="between"><span class="lbl">LAST 2 WEEKS</span><span class="lbl key"><i class="k-hit"></i>HIT <i class="k-miss"></i>MISSED</span></div><div class="mt">${barChart(h, 14, fmtFor(h))}</div></section>
  <section class="panel enter" style="--i:3"><div class="lbl" style="margin-bottom:10px">LAST 28 DAYS</div>${cells(list)}
    <div class="legend"><span><i style="background:var(--cy)"></i>hit</span><span><i style="background:var(--dim2)"></i>miss</span><span><i style="background:repeating-linear-gradient(45deg,transparent 0 2px,var(--dim2) 2px 3px)"></i>no check-in</span></div></section>
  ${c && !L.rampActive(h) ? `<section class="panel enter" style="--i:4"><div class="tr-head"><span class="lbl">30-DAY SIGNAL</span><span class="sm">AVG ${c.avg}</span></div>${c.svg}</section>` : ''}
  ${h.cue || h.tiny ? `<section class="panel focus enter" style="--i:5"><p class="cue" style="margin:0">${h.cue ? `<b>When/then:</b> ${esc(h.cue)}` : ''}${h.tiny ? `<br><b>Tiny version:</b> ${esc(h.tiny)}` : ''}</p></section>` : ''}
  <div class="g2 enter" style="--i:6"><button class="btn" data-act="edit">EDIT HABIT</button>${h.status !== 'focus' && h.target ? '<button class="btn" data-act="focus">MAKE FOCUS</button>' : '<span></span>'}</div>`;

  return { html, mount: (root) => mount(root, ctx, h) };
}

function mount(root, ctx, h) {
  const save = async (msg) => { await saveMeta('habits'); sfx.check(); if (msg) toast(msg); ctx.go('habit', {}, true); };
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'back') { sfx.nav(); ctx.go(back); }
    if (a === 'edit') { sfx.tap(); ctx.editHabit(h.id); }
    if (a === 'focus') {
      if (!confirm(`Make "${L.nameOf(h)}" your focus habit? The current focus keeps being tracked.`)) return;
      L.setFocus(h.id); await saveMeta('settings'); save('Focus updated');
    }
    if (a === 'len') { h.ramp = { from: null, start: null, ...(h.ramp || {}), days: Number(b.dataset.d) }; save(`Path length: ${b.dataset.d} days`); }
    if (a === 'remove') { if (!confirm('Remove the path? The full goal will apply from today.')) return; h.ramp = null; save('Path removed'); }
    if (a === 'start') {
      const inp = root.querySelector('#from');
      let from = inp?.value;
      const kind = L.rampKind(h);
      if (kind === 'freq') from = Number(from);
      else if (h.type !== 'time') from = from === '' ? null : Number(from);
      if (from == null || from === '' || (typeof from === 'number' && isNaN(from))) {
        // no start point typed: use today's log if there is one, otherwise wait for the first log
        h.ramp = { days: h.ramp?.days || 30, start: null, from: null };
        L.autoStartRamps(today());
        await save(h.ramp.start ? 'Path started from today\'s log' : 'Path will start on your first log');
        return;
      }
      h.ramp = { days: h.ramp?.days || 30, start: today(), from };
      save('Path started');
    }
  });
}
