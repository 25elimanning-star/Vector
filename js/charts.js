// Hand-drawn SVG charts. No libraries.
import { fmtShort, parse, addDays, diffDays } from './util.js';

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
