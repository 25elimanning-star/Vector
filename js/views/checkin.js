// CHECK-IN — morning + night. Every tap saves instantly.
import { S, day, saveDay, saveMeta } from '../db.js';
import { today, addDays, fmtDate, esc, nowHM, toMin, fromMin, fmtDur, fmtNum } from '../util.js';
import * as L from '../logic.js';
import { paceBar, ICON, burst, celebrate, $, $$, hIcon } from '../ui.js';
import { pickEdge } from '../content.js';
import { sfx } from '../sound.js';

let st = { date: null, slot: null };
// tap-to-fill amounts, so most logs never need the keyboard
const QUICK = { mi: [0.5, 1, 1.5, 2, 3, 5], pages: [5, 10, 20, 30], min: [10, 20, 30, 60] };

export function render(ctx, params = {}) {
  const t = today();
  if (params.date) st.date = params.date;
  if (params.slot) st.slot = params.slot;
  st.focus = params.focus || null;
  if (!st.date || st.date > t) st.date = t;
  // 12am–4am still counts as last night
  if (!st.slot && new Date().getHours() < 4) { st.slot = 'night'; if (!params.date) st.date = addDays(t, -1); }
  if (!st.slot) st.slot = new Date().getHours() < S.settings.morningEnds ? 'morning' : 'night';
  const { date, slot } = st;
  const items = L.tracked().filter((h) => h.slot === slot);
  const rec = S.days[date];
  const locked = slot === 'morning' ? rec?.mDone : rec?.nDone;

  const html = `
  <div class="ci-head">
    <div class="seg"><button class="${slot === 'morning' ? 'on' : ''}" data-act="slot" data-s="morning">AM</button><button class="${slot === 'night' ? 'on' : ''}" data-act="slot" data-s="night">PM</button></div>
    <div class="ci-date"><button class="icon-btn" data-act="prev" aria-label="Previous day">${ICON.left}</button><span class="d">${date === t ? 'TODAY' : date === addDays(t, -1) ? 'LAST NIGHT' : fmtDate(date)}</span>
      <button class="icon-btn" data-act="next" aria-label="Next day" ${date >= t ? 'disabled style="opacity:.25"' : ''}>${ICON.right}</button></div>
  </div>
  <div class="ci-prog"><div class="lbl"><span>${slot === 'morning' ? 'MORNING' : 'NIGHT'} · ${locked ? 'SAVED' : 'TAP WHAT YOU DID'}</span><span id="ci-count"></span></div><div id="ci-bar"></div></div>
  ${items.map((h, i) => card(h, date, i)).join('')}
  ${slot === 'night' ? extras(date, items.length) : ''}
  <div class="lockin"><button class="btn pri" data-act="lock">${ICON.check}${locked ? 'SAVE CHANGES' : 'DONE'}</button></div>
  <p class="hint center">Everything saves as you tap. Skip anything you don't know.</p>`;

  return { html, mount: (root) => mount(root, ctx) };
}

// ---------- cards ----------
function card(h, date, i) {
  const v = L.getVal(h, date);
  const hit = h.target ? L.isHit(h, v, date) : L.hasVal(h, v);
  return `<section class="card enter ${hit ? 'hit' : ''} ${L.hasVal(h, v) ? 'has' : ''}" style="--i:${i}" data-card="${h.id}">
    <div class="c-hd"><span class="ico">${hIcon(h)}</span><span class="nm">${esc(L.nameOf(h))}</span><span class="tg">${L.rampActive(h) && L.pathInfo(h).state === 'active' ? 'STEP ' : ''}${L.targetText(h, date)}</span></div>
    <div class="c-body">${widget(h, v, date)}</div>
    ${h.tiny && h.type !== 'sleep' ? `<div class="tiny"><b>Bad day? Just:</b> ${esc(h.tiny)}</div>` : ''}
  </section>`;
}

const TICK = ICON.tick;

function widget(h, v, date) {
  switch (h.type) {
    case 'check':
      return `<button class="toggle ${v === true ? 'on' : ''}" data-act="toggle"><span class="bx">${TICK}</span>${v === true ? 'DONE' : 'TAP WHEN DONE'}</button>`;
    case 'time':
      return `<div class="time-row"><button class="btn" data-act="tstep" data-d="-15">−15</button>
        <input class="field" type="time" data-in="time" value="${esc(v || '')}">
        <button class="btn" data-act="tstep" data-d="15">+15</button><button class="btn" data-act="now">NOW</button></div>`;
    case 'checklist': {
      const doneIds = Array.isArray(v) ? v : [];
      return `<div class="list-tg">${(h.items || []).map((it) => `<button class="${doneIds.includes(it.id) ? 'on' : ''}" data-act="cl" data-item="${it.id}"><span class="bx">${TICK}</span>${esc(it.text)}</button>`).join('')}</div>
        <button class="btn sm mt" data-act="cl-all">ALL DONE</button>`;
    }
    case 'number':
      return `${QUICK[h.unit] ? `<div class="qn">${QUICK[h.unit].map((q) => `<button class="${Number(v) === q ? 'on' : ''}" data-qn="${q}">${q}</button>`).join('')}</div>` : ''}<div class="unit-row"><input class="field" type="number" inputmode="decimal" step="any" data-in="num" placeholder="${QUICK[h.unit] ? 'or type it' : '0'}" value="${v ?? ''}"><span class="u">${esc((h.unit || '').toUpperCase())}</span></div>`;
    case 'count': {
      const min = h.min ?? 0, max = h.max ?? 3;
      return `<div class="counts">${Array.from({ length: max - min + 1 }, (_, k) => min + k).map((n) => `<button class="${v === n ? 'on' : ''}" data-act="cnt" data-n="${n}">${n}</button>`).join('')}</div>`;
    }
    case 'slider': {
      const min = h.min ?? 1, max = h.max ?? 10, step = h.step || 1;
      const val = v ?? Math.round((min + max) / 2);
      const p = ((val - min) / (max - min)) * 100;
      return `<div class="slider-v ${v == null ? 'unset' : ''}" data-sv>${v == null ? '–' : v}</div>
        <input class="rng" type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-in="slider" style="--p:${p}%">
        <div class="rng-l"><span>${esc(h.minLabel || min)}</span><span>${esc(h.maxLabel || max)}</span></div>`;
    }
    case 'duration': {
      const hh = v != null ? Math.floor(v / 60) : '', mm = v != null ? v % 60 : '';
      return `<div class="qn">${[2, 3, 4, 5, 6, 8].map((q) => `<button class="${v === q * 60 ? 'on' : ''}" data-qd="${q}">${q}h</button>`).join('')}</div><div class="dur-row"><input class="field" type="number" inputmode="numeric" pattern="[0-9]*" data-in="dur-h" placeholder="0" value="${hh}"><span class="lbl">H</span>
        <input class="field" type="number" inputmode="numeric" pattern="[0-9]*" data-in="dur-m" placeholder="0" value="${mm}"><span class="lbl">M</span></div>
        <p class="hint">From Settings → Screen Time on your iPhone.</p>`;
    }
    case 'activity': {
      const a = v || {};
      const mins = [10, 20, 30, 45, 60, 90];
      return `<div class="sub-l">WHAT</div><div class="chipset">${(h.options || ['Other']).map((o) => `<button class="${a.type === o ? 'on' : ''}" data-act="act-type" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
        <div class="sub-l">MINUTES</div><div class="chipset">${mins.map((m) => `<button class="${a.min === m ? 'on' : ''}" data-act="act-min" data-v="${m}">${m}</button>`).join('')}
        <input class="field" style="width:84px;min-height:40px;font-size:16px" type="number" inputmode="numeric" pattern="[0-9]*" data-in="act-min" placeholder="other" value="${a.min && !mins.includes(a.min) ? a.min : ''}"></div>`;
    }
    case 'text':
      return `<input class="field txt" type="text" maxlength="160" data-in="text" placeholder="One line about today…" value="${esc(v || '')}">`;
    case 'sleep': {
      const raw = S.days[date]?.v?.[h.id];
      const auto = typeof raw === 'number' ? null : L.sleepHours(h, date);
      const show = typeof raw === 'number' ? raw : auto;
      return `<div class="sleep-big">${show != null ? fmtDur(show * 60) : '--'}</div>
        <p class="hint center">${auto != null ? 'Calculated from last night\'s bedtime → today\'s wake time.' : typeof raw === 'number' ? 'Entered by hand.' : 'Log your wake time (and bedtime tonight) and this fills itself in. Or enter it:'}</p>
        <div class="unit-row mt"><input class="field" type="number" inputmode="decimal" step="0.25" data-in="sleep" placeholder="hours" value="${typeof raw === 'number' ? raw : ''}"><span class="u">HOURS</span></div>`;
    }
    default: return '';
  }
}

function extras(date, n) {
  let out = '';
  const rec = S.days[date];
  if (S.settings.edgeOn) {
    const e = rec?.edge || { level: S.settings.edgeLevel, roll: 0, done: false };
    const text = e.text || pickEdge(date, e.level, e.roll, S.settings.customEdges || []);
    out += `<section class="card enter ${e.done ? 'hit' : ''}" style="--i:${n}" data-card="__edge">
      <div class="c-hd"><span class="ico">${hIcon('bolt')}</span><span class="nm">Bonus challenge</span><span class="tg">OPTIONAL</span></div>
      <p style="margin:0 0 12px;color:var(--dim);font-size:14px">${esc(text)}</p>
      <button class="toggle ${e.done ? 'on' : ''}" data-act="edge"><span class="bx">${TICK}</span>${e.done ? 'DONE' : 'DID IT?'}</button></section>`;
  }
  for (const c of L.activeChallenges()) {
    if (L.isReps(c)) {
      const done = L.chDone(c, date), tg = L.chTarget(c, date);
      const pt = L.chPart(c, date);
      const sets = pt?.sets || c.sets;
      out += `<section class="card enter ${done >= tg ? 'hit' : ''}" style="--i:${n + 1}" data-card="__${c.id}">
        <div class="c-hd"><span class="ico">${hIcon('lift')}</span><span class="nm">${pt ? `${esc(pt.day)} · ${esc(pt.name)}` : esc(c.name)}</span><span class="tg">${fmtNum(done)} / ${fmtNum(tg)}</span></div>
        <div class="counts">${sets.map((s) => `<button data-act="rep" data-c="${c.id}" data-n="${s}">+${s}</button>`).join('')}<button data-act="rep" data-c="${c.id}" data-n="-${sets[0]}">−${sets[0]}</button></div></section>`;
    } else if (!L.chPace(c).finished) {
      const d = L.chDone(c, date) === true;
      out += `<section class="card enter ${d ? 'hit' : ''}" style="--i:${n + 1}" data-card="__${c.id}">
        <div class="c-hd"><span class="ico">${hIcon('flag')}</span><span class="nm">${esc(c.name)}</span><span class="tg">CHALLENGE</span></div>
        <button class="toggle ${d ? 'on' : ''}" data-act="chd" data-c="${c.id}"><span class="bx">${TICK}</span>${d ? 'DONE' : 'TAP WHEN DONE'}</button></section>`;
    }
  }
  return out;
}

// ---------- behaviour ----------
function mount(root, ctx) {
  const H = (id) => S.habits.find((h) => h.id === id);
  const { date, slot } = st;

  const progress = () => {
    const items = L.tracked().filter((h) => h.slot === slot);
    const n = items.filter((h) => L.hasVal(h, L.getVal(h, date))).length;
    $('#ci-count', root).textContent = `${n}/${items.length}`;
    $('#ci-bar', root).innerHTML = paceBar(items.length ? n / items.length : 0, { status: n === items.length ? 'on' : 'cal' });
  };
  progress();
  if (st.focus) { const c = root.querySelector(`[data-card="${st.focus}"]`); st.focus = null; if (c) setTimeout(() => { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.add('flash'); }, 350); }

  const refreshCard = (h, { body = true } = {}) => {
    const el = root.querySelector(`[data-card="${h.id}"]`);
    if (!el) return;
    const v = L.getVal(h, date);
    const wasHit = el.classList.contains('hit');
    const hit = h.target ? L.isHit(h, v, date) : L.hasVal(h, v);
    el.classList.toggle('hit', hit);
    el.classList.toggle('has', L.hasVal(h, v));
    el.querySelector('.tg').textContent = `${L.rampActive(h) && L.pathInfo(h).state === 'active' ? 'STEP ' : ''}${L.targetText(h, date)}`;
    if (body) el.querySelector('.c-body').innerHTML = widget(h, v, date);
    if (hit && !wasHit) { burst(el.querySelector('.c-hd .ico')); sfx.check(); }
    progress();
  };

  // a gradual path begins from your first real log (typed numbers wait until you leave the field)
  const tryStart = () => {
    if (!L.autoStartRamps(date)) return;
    saveMeta('habits');
    L.tracked().forEach((x) => refreshCard(x, { body: false }));
  };
  root.addEventListener('change', (e) => { if (e.target.closest('[data-in]')) tryStart(); });

  const set = (h, v, opts) => {
    const r = day(date);
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) delete r.v[h.id];
    else r.v[h.id] = v;
    saveDay(date);
    if (opts?.body !== false) tryStart();
    refreshCard(h, opts);
    // waking up changes last night's sleep; bedtime changes tomorrow's
    if (h.type === 'time') S.habits.filter((x) => x.type === 'sleep').forEach((s) => refreshCard(s));
  };

  root.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const a = el.dataset.act;
    const cardEl = el.closest('[data-card]');
    const h = cardEl && H(cardEl.dataset.card);
    const v = h ? S.days[date]?.v?.[h.id] : null;
    switch (a) {
      case 'slot': if (st.slot !== el.dataset.s) { st.slot = el.dataset.s; sfx.nav(); ctx.go('checkin', {}, true); } break;
      case 'prev': st.date = addDays(date, -1); sfx.nav(); ctx.go('checkin', {}, true); break;
      case 'next': if (date < today()) { st.date = addDays(date, 1); sfx.nav(); ctx.go('checkin', {}, true); } break;
      case 'toggle': { const nv = v === true ? null : true; if (!nv) sfx.uncheck(); set(h, nv); break; }
      case 'cl': {
        const arr = Array.isArray(v) ? [...v] : [];
        const id = el.dataset.item;
        const k = arr.indexOf(id);
        if (k >= 0) { arr.splice(k, 1); sfx.uncheck(); } else { arr.push(id); sfx.tap(); }
        set(h, arr); break;
      }
      case 'cl-all': set(h, (h.items || []).map((i) => i.id)); break;
      case 'cnt': { const n = Number(el.dataset.n); sfx.tap(); set(h, v === n ? null : n); break; }
      case 'tstep': { const base = toMin(v) ?? toMin(nowHM()); sfx.tap(); set(h, fromMin(base + Number(el.dataset.d))); break; }
      case 'now': sfx.tap(); set(h, nowHM()); break;
      case 'act-type': { const o = { ...(v || {}) }; o.type = o.type === el.dataset.v ? null : el.dataset.v; if (o.type && !o.min) o.min = 20; sfx.tap(); set(h, o.type || o.min ? o : null); break; }
      case 'act-min': { const o = { ...(v || {}) }; const m = Number(el.dataset.v); o.min = o.min === m ? null : m; if (o.min && !o.type) o.type = 'Other'; sfx.tap(); set(h, o.type || o.min ? o : null); break; }
      case 'edge': {
        const r = day(date); const e0 = r.edge || { level: S.settings.edgeLevel, roll: 0, done: false };
        r.edge = { ...e0, text: e0.text || pickEdge(date, e0.level, e0.roll, S.settings.customEdges || []), done: !e0.done };
        saveDay(date);
        cardEl.classList.toggle('hit', r.edge.done);
        el.classList.toggle('on', r.edge.done);
        el.lastChild.textContent = r.edge.done ? 'CLEARED' : 'DID IT?';
        if (r.edge.done) { burst(el); sfx.check(); } else sfx.uncheck();
        break;
      }
      case 'rep': {
        const c = S.challenges.find((x) => x.id === el.dataset.c);
        const r = day(date); r.ch = r.ch || {};
        r.ch[c.id] = Math.max(0, (r.ch[c.id] || 0) + Number(el.dataset.n));
        saveDay(date);
        const tg = L.chTarget(c, date), done = r.ch[c.id];
        const was = cardEl.classList.contains('hit');
        cardEl.classList.toggle('hit', done >= tg);
        cardEl.querySelector('.tg').textContent = `${fmtNum(done)} / ${fmtNum(tg)}`;
        if (done >= tg && !was) { burst(el); sfx.check(); } else sfx.rep();
        break;
      }
      case 'chd': {
        const c = S.challenges.find((x) => x.id === el.dataset.c);
        const r = day(date); r.ch = r.ch || {}; r.ch[c.id] = !(r.ch[c.id] === true);
        saveDay(date);
        cardEl.classList.toggle('hit', r.ch[c.id]); el.classList.toggle('on', r.ch[c.id]);
        el.lastChild.textContent = r.ch[c.id] ? 'DONE' : 'TAP WHEN DONE';
        if (r.ch[c.id]) { burst(el); sfx.check(); } else sfx.uncheck();
        break;
      }
      case 'lock': {
        const r = day(date);
        r[slot === 'morning' ? 'mDone' : 'nDone'] = Date.now();
        saveDay(date);
        const ds = L.dayScore(date);
        sfx.complete();
        const f = L.dayFactor(date);
        const gain = slot === 'night' ? `TODAY ${f > 1 ? '+' : ''}${((f - 1) * 100).toFixed(2)}% · ${ds.hits}/${ds.total} HITS` : `${ds.hits}/${ds.total} HITS SO FAR · SEE YOU TONIGHT`;
        await celebrate(slot === 'morning' ? 'MORNING LOCKED' : 'DAY LOCKED', gain, slot === 'night' ? `${Math.round(ds.score * 100)}%` : '');
        ctx.go('home');
        break;
      }
    }
  });

  root.addEventListener('click', (e) => {
    const q = e.target.closest('[data-qn], [data-qd]'); if (!q) return;
    const card = q.closest('[data-card]');
    if (q.dataset.qn) { const inp = card.querySelector('[data-in="num"]'); inp.value = q.dataset.qn; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); }
    else { const hI = card.querySelector('[data-in="dur-h"]'), mI = card.querySelector('[data-in="dur-m"]'); hI.value = q.dataset.qd; mI.value = 0; hI.dispatchEvent(new Event('input', { bubbles: true })); hI.dispatchEvent(new Event('change', { bubbles: true })); }
    q.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === q));
    burst(q);
  });
  root.addEventListener('input', (e) => {
    const el = e.target.closest('[data-in]');
    if (!el) return;
    const cardEl = el.closest('[data-card]');
    const h = H(cardEl.dataset.card);
    const v = S.days[date]?.v?.[h.id];
    const k = el.dataset.in;
    const num = (x) => (x === '' || x == null || isNaN(Number(x)) ? null : Number(x));
    switch (k) {
      case 'num': set(h, num(el.value), { body: false }); break;
      case 'sleep': set(h, num(el.value), { body: false }); break;
      case 'text': set(h, el.value.trim() ? el.value : null, { body: false }); break;
      case 'time': set(h, el.value || null, { body: false }); break;
      case 'slider': {
        const n = Number(el.value);
        const p = ((n - el.min) / (el.max - el.min)) * 100;
        el.style.setProperty('--p', `${p}%`);
        const sv = cardEl.querySelector('[data-sv]');
        sv.textContent = n; sv.classList.remove('unset');
        sfx.tap();
        set(h, n, { body: false });
        break;
      }
      case 'dur-h': case 'dur-m': {
        const hh = num($('[data-in="dur-h"]', cardEl).value), mm = num($('[data-in="dur-m"]', cardEl).value);
        set(h, hh == null && mm == null ? null : (hh || 0) * 60 + (mm || 0), { body: false });
        break;
      }
      case 'act-min': {
        const o = { ...(v || {}) }; o.min = num(el.value); if (o.min && !o.type) o.type = 'Other';
        $$('[data-act="act-min"]', cardEl).forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === o.min));
        set(h, o.type || o.min ? o : null, { body: false });
        break;
      }
    }
  });
  // first touch on a slider counts as a value even without moving it
  root.addEventListener('change', (e) => {
    const el = e.target.closest('[data-in="slider"]');
    if (el) el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
