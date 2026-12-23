// WEEK — Sunday summary + 10-minute reflection + history.
import { S, saveWeek } from '../db.js';
import { today, addDays, esc, fmtShort, fmtNum, weekStart } from '../util.js';
import * as L from '../logic.js';
import { ICON, celebrate, sc, hIcon } from '../ui.js';
import { sfx } from '../sound.js';

export const FEEL = ['Rough', 'Meh', 'OK', 'Good', 'Great'];
export const QUESTIONS = [
  ['well', 'What went well this week?'],
  ['way', 'What got in the way?'],
  ['proud', 'When was I proud of who I was?'],
  ['change', 'One thing to change next week.'],
];

let wk = null;

export function render(ctx, params = {}) {
  const cur = weekStart(today());
  if (params.week) wk = params.week;
  if (!wk || wk > cur) wk = cur;
  const sum = L.weekSummary(wk);
  const w = S.weeks[wk] || { week: wk, a: {} };
  let i = 0; const I = () => `style="--i:${i++}"`;

  const rows = sum.rows.map((r) => `<tr><td><span class="ico-in">${hIcon(r.h)}</span>${esc(L.nameOf(r.h))}</td><td class="n">${r.value ?? ''}</td><td class="n">${r.hits ?? ''}</td></tr>`).join('');
  const past = Object.values(S.weeks).filter((x) => x.saved && x.week !== wk).sort((a, b) => (a.week < b.week ? 1 : -1));

  const html = `
  <header class="top"><div class="brand">WEEKLY</div><span class="date-chip">${w.saved ? 'REVIEW SAVED' : 'SUNDAYS · 1 MIN'}</span></header>
  <div class="wk-nav"><button class="icon-btn" data-act="prev">${ICON.left}</button><span class="d">${fmtShort(wk)} – ${fmtShort(addDays(wk, 6))}</span>
    <button class="icon-btn" data-act="next" ${wk >= cur ? 'disabled style="opacity:.25"' : ''}>${ICON.right}</button></div>

  <section class="panel enter" ${I()}>
    <span class="lbl">THE WEEK IN NUMBERS</span>
    <div class="stats">
      <div class="stat"><div class="lbl">CHECK-INS</div><div class="v">${sum.checkins}/${sum.days.length || 7}</div></div>
      <div class="stat"><div class="lbl">AVG DAY</div><div class="v">${sum.avgScore == null ? '--' : Math.round(sum.avgScore * 100) + '%'}</div></div>
      <div class="stat"><div class="lbl">1% CHANGE</div><div class="v ${sum.factor > 1 ? 'ok-t' : ''}">+${((sum.factor - 1) * 100).toFixed(1)}%</div></div>
      <div class="stat"><div class="lbl">EDGES</div><div class="v">${sum.edges}</div></div>
      ${sum.ch.map((c) => `<div class="stat"><div class="lbl">${esc(c.c.name.toUpperCase())}</div><div class="v">${fmtNum(c.total)}</div></div>`).join('')}
    </div>
    <table class="rt mt"><tr><td class="lbl">HABIT</td><td class="n lbl">THIS WEEK</td><td class="n lbl">HITS</td></tr>${rows}</table>
    ${sum.notes.length ? `<div class="sub-l" style="margin-top:16px">YOUR NOTES</div>${sum.notes.map((n) => `<p class="hint" style="margin:4px 0"><span class="mono">${fmtShort(n.d)}</span> — ${esc(n.n)}</p>`).join('')}` : ''}
  </section>

  <h2 class="sec">ONE TAP</h2>
  <section class="panel enter" ${I()}>
    <div class="q"><label>How did this week feel?</label><div class="qn feel">${FEEL.map((f, n) => `<button class="${w.a?.feel === n + 1 ? 'on' : ''}" data-act="feel" data-n="${n + 1}">${f}</button>`).join('')}</div></div>
    <p class="hint">Just tap. No writing. The numbers above do the rest.</p>
    <button class="btn pri wide" data-act="save">${ICON.check}${w.saved ? 'UPDATE REVIEW' : 'SAVE REVIEW'}</button>
  </section>

  <h2 class="sec">PAST WEEKS<span class="sec-r">${past.length}</span></h2>
  ${past.length ? past.map((p) => `<details class="past enter" ${I()}><summary><span>${fmtShort(p.week)} – ${fmtShort(addDays(p.week, 6))}</span><span class="${p.snap ? sc(p.snap.avg >= 0.8 ? 'on' : p.snap.avg >= 0.5 ? 'slip' : 'behind') : ''}-t">${p.snap?.avg != null ? Math.round(p.snap.avg * 100) + '%' : ''}</span></summary>
    <div class="pb">${p.a?.feel ? `<h5>How it felt</h5><p>${FEEL[p.a.feel - 1]}</p>` : ''}${QUESTIONS.map(([k, q]) => (p.a?.[k] ? `<h5>${q}</h5><p>${esc(p.a[k])}</p>` : '')).join('')}</div></details>`).join('') : '<p class="hint">Your saved weekly reviews will stack up here.</p>'}`;

  return { html, mount: (root) => mount(root, ctx) };
}

function mount(root, ctx) {
  const cur = weekStart(today());
  let timer;
  const store = () => {
    const w = S.weeks[wk] || (S.weeks[wk] = { week: wk, a: {} });
    root.querySelectorAll('[data-q]').forEach((ta) => { w.a[ta.dataset.q] = ta.value; });
    return w;
  };
  root.addEventListener('input', (e) => {
    if (!e.target.matches('[data-q]')) return;
    clearTimeout(timer);
    timer = setTimeout(() => { store(); saveWeek(wk); }, 400);
  });
  root.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    if (el.dataset.act === 'prev') { wk = addDays(wk, -7); sfx.nav(); ctx.go('week', {}, true); }
    if (el.dataset.act === 'next' && wk < cur) { wk = addDays(wk, 7); sfx.nav(); ctx.go('week', {}, true); }
    if (el.dataset.act === 'feel') {
      const ww = store(); ww.a.feel = Number(el.dataset.n);
      el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el));
      await saveWeek(wk); sfx.check();
    }
    if (el.dataset.act === 'save') {
      const w = store();
      const sum = L.weekSummary(wk);
      w.saved = today();
      w.snap = { avg: sum.avgScore, factor: sum.factor, checkins: sum.checkins, edges: sum.edges };
      await saveWeek(wk);
      sfx.complete();
      await celebrate('WEEK REVIEWED', 'NEXT WEEK STARTS MONDAY');
      ctx.go('week', {}, true);
    }
  });
}
