// TRENDS — 1% curve, year heatmap, a chart for every number you log, hit-rate table.
import { S } from '../db.js';
import { today, addDays, esc, fmtTime, fmtDur, toMin, avg } from '../util.js';
import * as L from '../logic.js';
import { lineChart, compoundChart, heatmap, barChart } from '../charts.js';
import { count, sc, hIcon } from '../ui.js';
import { sfx } from '../sound.js';
import { tallyCards } from '../totals.js';

let range = 30;
let tscope = null; // 'all' | 'season'

function tallySection(I, si) {
  const scope = tscope || (si.warm ? 'all' : 'season');
  const { o, cards } = tallyCards(scope);
  const head = `<h2 class="sec">THE TALLY<span class="sec-r"><span class="seg sm-seg">${[['season', 'SEASON'], ['all', 'ALL TIME']].map(([v, l]) => `<button class="${scope === v ? 'on' : ''}" data-act="tscope" data-v="${v}">${l}</button>`).join('')}</span></span></h2>`;
  if (!cards.length) return `${head}<section class="panel enter" ${I()}><p class="hint" style="margin:0">${scope === 'season' && si.warm ? 'The season starts Jan 1. Switch to ALL TIME to see your warm-up totals.' : 'Log miles, screen time, wake-ups and reps, and your totals add up here: miles walked, hours taken back from your phone, height climbed in pull-ups.'}</p></section>`;
  return `${head}
  <div class="tally">${cards.map((c) => `<section class="panel tcard enter" ${I()}>
    <div class="tc-top"><span class="tc-ico">${hIcon(c.icon)}</span><span class="lbl">${c.unit}</span></div>
    <div class="tc-big">${count(c.big, c.dp)}</div>
    ${c.sub ? `<div class="tc-sub">${c.sub}</div>` : ''}
    ${c.eq ? `<div class="tc-eq">${c.eq}</div>` : ''}
    ${c.next ? `<div class="tc-next">NEXT: ${c.next}</div>` : ''}
  </section>`).join('')}</div>
  <div class="stats enter" ${I()} style="margin:0 0 6px"><div class="stat"><div class="lbl">CHECK-INS</div><div class="v">${o.checkins}</div></div><div class="stat"><div class="lbl">HABITS HIT</div><div class="v">${o.hits}</div></div><div class="stat"><div class="lbl">PERFECT DAYS</div><div class="v">${o.perfect}</div></div></div>`;
}

export function seriesFor(h, days) {
  const t = today();
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(t, -i);
    const v = L.getVal(h, d);
    let y = null;
    if (v != null && v !== '') {
      if (h.type === 'time') y = toMin(v);
      else if (h.type === 'activity') y = v.min || null;
      else if (['number', 'count', 'slider', 'duration', 'sleep'].includes(h.type)) y = Number(v);
    }
    out.push({ date: d, y });
  }
  return out;
}

export function chartFor(h, days) {
  const s = seriesFor(h, days);
  const t = h.target || {};
  const o = {};
  if (h.type === 'time') {
    o.fmt = (m) => fmtTime(`${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(Math.round(((m % 60) + 60) % 60)).padStart(2, '0')}`).replace(':00 ', ' ');
    if (t.op === 'between') o.band = [toMin(t.value), toMin(t.value2)];
    // bedtimes after midnight: lift them above evening times so the line doesn't jump
    if (s.some((p) => p.y != null && p.y > 1080)) s.forEach((p) => { if (p.y != null && p.y < 720) p.y += 1440; });
  } else if (h.type === 'duration') { o.fmt = (m) => fmtDur(m); if (t.op) o.line = Number(t.value); }
  else if (h.type === 'sleep') { o.fmt = (v) => `${v.toFixed(1)}h`; if (t.op) o.line = Number(t.value); }
  else if (h.type === 'number') { o.fmt = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v))); if (t.op) o.line = Number(t.value); }
  else if (h.type === 'activity') { o.fmt = (v) => `${Math.round(v)}m`; }
  else { o.fmt = (v) => String(Math.round(v * 10) / 10); if (t.op) o.line = Number(t.value); }
  const ys = s.map((p) => p.y).filter((y) => y != null);
  const a = avg(ys);
  // with only a few days logged, labelled bars read far better than a thin line
  const svg = ys.length < 10 ? barChart(h, 14, o.fmt) : lineChart(s, o);
  return { svg, avg: a == null ? '--' : o.fmt(a), n: ys.length };
}

export const CHARTABLE = ['time', 'number', 'count', 'slider', 'duration', 'sleep', 'activity'];

export function render(ctx) {
  const t = today();
  const si = L.seasonInfo();
  const cp = L.compound();
  let i = 0; const I = () => `style="--i:${i++}"`;
  const hs = L.tracked().filter((h) => CHARTABLE.includes(h.type));

  const charts = hs.map((h) => {
    const c = chartFor(h, range === 0 ? Math.max(7, L.seasonInfo().dayN) : range);
    return `<section class="panel enter tap" ${I()} data-act="habit" data-id="${h.id}">
      <div class="tr-head"><span class="nm"><span class="ico-in">${hIcon(h)}</span>${esc(L.nameOf(h))}</span><span class="sm">AVG ${c.avg}<br>${c.n} DAYS LOGGED</span></div>${c.svg}</section>`;
  }).join('');

  const table = L.targeted().map((h) => {
    const p = L.habitPace(h);
    return `<tr><td>${esc(L.nameOf(h))}</td><td class="n">${p.r7 ? `${Math.round(p.r7.rate * 100)}%` : '--'}</td><td class="n">${p.r30 ? `${Math.round(p.r30.rate * 100)}%` : '--'}</td><td class="n">${Math.round(p.target * 100)}%</td><td class="n ${sc(p.status)}-t">${p.label}</td></tr>`;
  }).join('');

  const html = `
  <header class="top"><div class="brand">TRENDS</div>
    <div class="seg">${[[7, '7D'], [30, '30D'], [90, '90D'], [0, 'ALL']].map(([v, l]) => `<button class="${range === v ? 'on' : ''}" data-act="range" data-v="${v}">${l}</button>`).join('')}</div></header>

  ${tallySection(I, si)}
  <section class="panel enter" ${I()}>
    <div class="tr-head"><span class="nm">The 1% curve</span><span class="sm ${sc(cp.status)}-t">${cp.label}</span></div>
    <div class="between" style="margin-bottom:8px"><span class="mono glow" style="font-size:26px;font-weight:700">${count(cp.value, 3, '×')}</span><span class="lbl">IDEAL ${cp.ideal.toFixed(3)}× · <span style="color:var(--gold)">- - -</span></span></div>
    ${compoundChart(cp)}
    <div class="stats">
      <div class="stat"><div class="lbl">DAYS</div><div class="v">${cp.n}</div></div>
      <div class="stat"><div class="lbl">1% DAYS EARNED</div><div class="v">${cp.earned.toFixed(1)}</div></div>
      <div class="stat"><div class="lbl">${si.warm ? 'PACE / YEAR' : 'PROJECTED'}</div><div class="v">${cp.projected.toFixed(1)}×</div></div>
    </div>
    <p class="hint">80%+ day = +1% · 50–79% = +0.5% · EDGE = +0.25% · skipped day = 0%. A perfect year = ${cp.goal.toFixed(1)}×.</p>
  </section>

  <h2 class="sec">${si.warm ? 'WARM-UP' : `SEASON ${si.year}`} MAP</h2>
  <section class="panel enter" ${I()}>
    ${heatmap(si.start, si.end, (d) => (S.days[d] ? L.dayScore(d).score : null), t)}
    <div class="legend"><span><i style="background:var(--cy)"></i>80%+</span><span><i style="background:rgba(var(--ac-rgb),.55)"></i>50–79%</span><span><i style="background:rgba(var(--ac-rgb),.25)"></i>20–49%</span><span><i style="background:var(--dim2)"></i>&lt;20%</span><span><i style="border:1px solid var(--dim2)"></i>no check-in</span></div>
  </section>

  <h2 class="sec">HIT RATES</h2>
  <section class="panel enter" ${I()}><table class="rt"><tr><td class="lbl">HABIT</td><td class="n lbl">7D</td><td class="n lbl">30D</td><td class="n lbl">GOAL</td><td></td></tr>${table}</table></section>

  <h2 class="sec">SIGNALS</h2>
  ${charts}`;
  return { html, mount: (root) => root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    if (el.dataset.act === 'tscope') { tscope = el.dataset.v; sfx.nav(); ctx.go('trends', {}, true); return; }
    if (el.dataset.act === 'range') { range = Number(el.dataset.v); sfx.nav(); ctx.go('trends', {}, true); }
    if (el.dataset.act === 'habit') { sfx.tap(); ctx.openHabit(el.dataset.id); }
  }) };
}
