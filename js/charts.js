// Hand-drawn SVG charts. No libraries.
import { fmtShort, parse, addDays, diffDays, today } from './util.js';
import * as L from './logic.js';

const W = 330, H = 150, PL = 40, PR = 10, PT = 14, PB = 22;
let gid = 0;

/**
 * series: [{date, y}] (y may be null → gap)
 * opts: { fmt(y)→string, band:[lo,hi] | null, line: number | null, invert: false }
 */
export function lineChart(series, opts = {}) {
  const fmt = opts.fmt || ((v) => String(Math.round(v)));
  const ys = series.map((p) => p.y).filter((y) => y != null && !isNaN(y));
  const gs = (opts.guide || []).filter((g) => g != null && !isNaN(g));
  if (ys.length === 0 && !gs.length) return `<div class="chart-empty">NO DATA YET — LOG A FEW DAYS</div>`;
  const ref = [...ys, ...gs];
  if (opts.band) ref.push(...opts.band);
  if (opts.line != null) ref.push(opts.line);
  let lo = Math.min(...ref), hi = Math.max(...ref);
  if (lo === hi) { lo -= 1; hi += 1; }
  const padY = (hi - lo) * 0.12; lo -= padY; hi += padY;
  const n = series.length;
  const x = (i) => PL + (n === 1 ? (W - PL - PR) / 2 : (i / (n - 1)) * (W - PL - PR));
  const y = (v) => PT + (1 - (v - lo) / (hi - lo)) * (H - PT - PB);
  const id = 'g' + (++gid);

  // break into segments at gaps
  const segs = []; let cur = [];
  series.forEach((p, i) => {
    if (p.y == null || isNaN(p.y)) { if (cur.length) segs.push(cur); cur = []; }
    else cur.push([x(i), y(p.y)]);
  });
  if (cur.length) segs.push(cur);

  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
  const area = (pts) => `${path(pts)}L${pts[pts.length - 1][0].toFixed(1)},${H - PB}L${pts[0][0].toFixed(1)},${H - PB}Z`;

  const gpath = opts.guide ? opts.guide.map((g, i) => (g == null ? null : [x(i), y(g)])).filter(Boolean) : [];
  const ticks = [lo + padY, (lo + hi) / 2, hi - padY];
  const last = series.map((p, i) => [p, i]).filter(([p]) => p.y != null).pop();
  const xl = [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i);

  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--cy)" stop-opacity=".32"/><stop offset="1" stop-color="var(--cy)" stop-opacity="0"/></linearGradient></defs>
  ${ticks.map((t) => `<line class="grid" x1="${PL}" x2="${W - PR}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${PL - 6}" y="${y(t) + 3}" text-anchor="end">${fmt(t)}</text>`).join('')}
  ${opts.band ? `<rect class="band" x="${PL}" width="${W - PL - PR}" y="${y(opts.band[1])}" height="${Math.max(1, y(opts.band[0]) - y(opts.band[1]))}"/>` : ''}
  ${opts.line != null ? `<line class="tline" x1="${PL}" x2="${W - PR}" y1="${y(opts.line)}" y2="${y(opts.line)}"/>` : ''}
  ${gpath.length > 1 ? `<path class="ideal" d="${path(gpath)}"/>` : ''}
  ${opts.todayIdx != null ? `<line class="nowline" x1="${x(opts.todayIdx)}" x2="${x(opts.todayIdx)}" y1="${PT}" y2="${H - PB}"/><text class="ax now" x="${x(opts.todayIdx)}" y="${PT - 4}" text-anchor="middle">TODAY</text>` : ''}
  ${segs.map((s) => `<path class="area" d="${area(s)}" fill="url(#${id})"/>`).join('')}
  ${segs.map((s) => s.length > 1 ? `<path class="ln draw" pathLength="1" d="${path(s)}"/>` : '').join('')}
  ${segs.map((s) => s.length === 1 ? `<circle class="dot" cx="${s[0][0]}" cy="${s[0][1]}" r="2.6"/>` : '').join('')}
  ${last ? `<circle class="pulse" cx="${x(last[1])}" cy="${y(last[0].y)}" r="3.6"/><text class="val" x="${Math.min(W - PR - 2, x(last[1]))}" y="${Math.max(10, y(last[0].y) - 8)}" text-anchor="end">${fmt(last[0].y)}</text>` : ''}
  ${xl.map((i) => `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${fmtShort(series[i].date)}</text>`).join('')}
</svg>`;
}

/** actual compound value vs. the perfect 1%-a-day curve */
export function compoundChart(cp, small = false) {
  const s = cp.series;
  const w = small ? 150 : W, h = small ? 64 : H;
  const pl = small ? 2 : PL, pr = small ? 2 : PR, pt = small ? 6 : PT, pb = small ? 4 : PB;
  if (s.length < 2) {
    return `<svg class="chart cmp ${small ? 'mini' : ''}" viewBox="0 0 ${w} ${h}"><line class="ideal" x1="${pl}" y1="${h - pb}" x2="${w - pr}" y2="${pt}"/><text class="ax" x="${w / 2}" y="${h / 2}" text-anchor="middle">${small ? '' : 'CURVE STARTS AFTER 2 DAYS'}</text></svg>`;
  }
  const hi = Math.max(...s.map((p) => Math.max(p.v, p.ideal))) * 1.03;
  const lo = Math.min(1, ...s.map((p) => p.v)) * 0.995;
  const n = s.length;
  const x = (i) => pl + (i / (n - 1)) * (w - pl - pr);
  const y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (h - pt - pb);
  const P = (key) => s.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join('');
  const id = 'c' + (++gid);
  return `<svg class="chart cmp ${small ? 'mini' : ''}" viewBox="0 0 ${w} ${h}">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--cy)" stop-opacity=".35"/><stop offset="1" stop-color="var(--cy)" stop-opacity="0"/></linearGradient></defs>
  ${small ? '' : [lo, (lo + hi) / 2, hi].map((t) => `<line class="grid" x1="${pl}" x2="${w - pr}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${pl - 6}" y="${y(t) + 3}" text-anchor="end">${t.toFixed(2)}×</text>`).join('')}
  <path class="ideal" d="${P('ideal')}"/>
  <path class="area" d="${P('v')}L${x(n - 1)},${h - pb}L${x(0)},${h - pb}Z" fill="url(#${id})"/>
  <path class="ln draw" pathLength="1" d="${P('v')}"/>
  <circle class="pulse" cx="${x(n - 1)}" cy="${y(s[n - 1].v)}" r="${small ? 2.8 : 3.6}"/>
  ${small ? '' : `<text class="ax" x="${pl}" y="${h - 6}">${fmtShort(s[0].date)}</text><text class="ax" x="${w - pr}" y="${h - 6}" text-anchor="end">${fmtShort(s[n - 1].date)}</text>`}
</svg>`;
}

/** GitHub-style grid of daily scores. scoreFn(date) → 0..1 or null */
export function heatmap(start, end, scoreFn, todayStr) {
  const lead = (parse(start).getDay() + 6) % 7; // Monday-first rows
  const total = diffDays(start, end) + 1;
  const cols = Math.ceil((total + lead) / 7);
  const g = 2.5, c = Math.max(11, Math.min(34, Math.floor(300 / cols) - g)); // big cells for short ranges
  const w = cols * (c + g), h = 7 * (c + g);
  let cells = '';
  for (let i = 0; i < total; i++) {
    const d = addDays(start, i);
    const k = i + lead, col = Math.floor(k / 7), row = k % 7;
    const s = d <= todayStr ? scoreFn(d) : undefined;
    const lvl = s === undefined ? 'f' : s === null ? 'n' : s >= 0.8 ? 4 : s >= 0.5 ? 3 : s > 0.2 ? 2 : 1;
    cells += `<rect class="hm l${lvl}${d === todayStr ? ' now' : ''}" x="${col * (c + g)}" y="${row * (c + g)}" width="${c}" height="${c}" rx="2" style="--i:${col}"><title>${d}</title></rect>`;
  }
  return `<div class="hm-wrap"><svg class="heat" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${cells}</svg></div>`;
}

// ---------- habit graphs: built to read well with only a few days of data ----------
const DL = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const shortTime = (v) => { const [h, m] = String(v).split(':').map(Number); const hh = h % 12 || 12; return m ? `${hh}:${String(m).padStart(2, '0')}` : String(hh); };

function barsData(h, n) {
  const t = today();
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(t, -i);
    const st = L.dayState(h, d);
    const v = L.getVal(h, d);
    let y = null, lab = '';
    if (st !== 'off' && L.hasVal(h, v)) {
      if (h.type === 'check' || h.type === 'text') { y = st === 'hit' ? 1 : 0.4; }
      else if (h.type === 'time') { y = st === 'hit' ? 1 : 0.55; lab = shortTime(v); }
      else if (h.type === 'checklist') { const k = v.filter((x) => (h.items || []).some((i) => i.id === x)).length; y = (h.items || []).length ? Math.max(0.12, k / h.items.length) : 1; lab = `${k}/${(h.items || []).length}`; }
      else { const nv = L.numOf(h, v); if (nv != null && !isNaN(nv)) { y = nv; lab = h.type === 'duration' ? `${Math.round(nv / 6) / 10}h` : h.type === 'sleep' ? `${Math.round(nv * 10) / 10}h` : nv >= 1000 ? `${Math.round(nv / 100) / 10}k` : String(Math.round(nv * 10) / 10); } }
    }
    out.push({ d, st, y, lab, dow: parse(d).getDay() });
  }
  return out;
}

/** last 7 days as dots with the day letter under each: filled = hit, ring = missed, faint = nothing logged */
export function weekDots(h) {
  return `<div class="wdots" aria-label="Last 7 days">${barsData(h, 7).map((p, i) => {
    const cls = p.st === 'off' || p.st === 'future' ? 'off' : p.st === 'hit' ? 'hit' : p.y != null ? 'miss' : p.d === today() ? 'todo' : 'gap';
    return `<span class="wd ${cls}${p.d === today() ? ' now' : ''}" style="--k:${i}"><i></i><b>${p.d === today() ? 'TODAY' : DL[p.dow]}</b></span>`;
  }).join('')}</div>`;
}
export const spark = (h) => weekDots(h);

/** bars with the real value on top of each, day letters underneath, and a labelled goal line */
export function barChart(h, n = 14, fmt = (v) => String(Math.round(v))) {
  const data = barsData(h, n);
  const logged = data.filter((p) => p.y != null).length;
  if (!logged) return `<div class="chart-empty">Log this a few times and your graph fills in here.</div>`;
  const nums = !['check', 'text', 'time', 'checklist'].includes(h.type);
  const tg = h.target?.op && nums ? L.numOf(h, L.effTarget(h, today())?.value) : null;
  const max = Math.max(1e-9, ...data.map((p) => p.y || 0), tg || 0) * 1.18;
  const w = W, hh = 170, pb = 30, pt = 18, pl = 6, pr = tg ? 34 : 6, bw = (w - pl - pr) / n;
  const Y = (v) => pt + (1 - v / max) * (hh - pt - pb);
  const showLab = n <= 14;
  const bars = data.map((p, i) => {
    const cx = pl + i * bw + bw / 2, ww = Math.min(22, bw * 0.66), x = cx - ww / 2;
    const day = `<text class="ax dl${p.d === today() ? ' now' : ''}" x="${cx}" y="${hh - 10}" text-anchor="middle">${p.d === today() ? 'TODAY' : DL[p.dow]}</text>`;
    if (p.y == null) return day + (p.st === 'off' || p.st === 'future' ? '' : `<rect class="bb gap" x="${x}" y="${hh - pb - 3}" width="${ww}" height="3" rx="1.5"/>`);
    const y = Y(p.y);
    return `<rect class="bb ${p.st === 'hit' ? 'hit' : 'miss'}" x="${x}" y="${y}" width="${ww}" height="${Math.max(3, hh - pb - y)}" rx="3" style="--k:${i}"/>`
      + (showLab && p.lab ? `<text class="blab ${p.st === 'hit' ? 'hit' : ''}" x="${cx}" y="${y - 5}" text-anchor="middle" style="--k:${i}">${p.lab}</text>` : '') + day;
  }).join('');
  const tl = tg ? `<line class="tline" x1="${pl}" x2="${w - pr + 2}" y1="${Y(tg)}" y2="${Y(tg)}"/><text class="glab" x="${w - pr + 5}" y="${Y(tg) - 2}">GOAL</text><text class="glab v" x="${w - pr + 5}" y="${Y(tg) + 9}">${fmt(tg)}</text>` : '';
  return `<svg class="chart bars" viewBox="0 0 ${w} ${hh}" role="img" aria-label="Last ${n} days">
    <line class="grid" x1="${pl}" x2="${w - pr}" y1="${hh - pb}" y2="${hh - pb}"/>${tl}${bars}</svg>
    ${logged < 5 ? `<p class="hint center" style="margin-top:4px">${logged} day${logged === 1 ? '' : 's'} logged so far. It gets clearer every day.</p>` : ''}`;
}
