// Small helpers used everywhere. Dates are always local "YYYY-MM-DD" strings.

export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => ymd(new Date());
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
/** whole days from a to b (b - a) */
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const uid = () => Math.random().toString(36).slice(2, 9);

export const toMin = (t) => {
  if (!t || typeof t !== 'string' || !t.includes(':')) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
export const fromMin = (m) => {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
export const fmtTime = (t) => {
  const m = toMin(t);
  if (m == null) return '--:--';
  let h = Math.floor(m / 60); const mm = pad(m % 60);
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mm} ${ap}`;
};
export const fmtDur = (mins) => {
  if (mins == null || isNaN(mins)) return '--';
  const h = Math.floor(mins / 60), m = Math.round(mins % 60);
  return h ? `${h}h ${pad(m)}m` : `${m}m`;
};
export const fmtNum = (n, dp = 0) => (n == null || isNaN(n)) ? '--' : Number(n).toLocaleString('en-US', { maximumFractionDigits: dp, minimumFractionDigits: dp });
export const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const dow = (s) => DOW[parse(s).getDay()];
export const fmtDate = (s) => { const d = parse(s); return `${DOW[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}`; };
export const fmtShort = (s) => { const d = parse(s); return `${MON[d.getMonth()]} ${d.getDate()}`; };
export const monthName = (i) => MON[i];

/** Monday of the week containing s */
export const weekStart = (s) => { const d = parse(s); const k = (d.getDay() + 6) % 7; return addDays(s, -k); };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** deterministic small hash for picking daily items */
export const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const avg = (a) => (a.length ? sum(a) / a.length : null);
