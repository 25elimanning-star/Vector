// HOME — identity, overall score, 1% meter, check-in, EDGE, focus, challenges, habits, milestones.
import { S, day, saveDay, saveMeta } from '../db.js';
import { today, fmtDate, esc, fmtNum, diffDays, monthName, parse, addDays, weekStart, nowHM, fmtTime, toMin } from '../util.js';
import * as L from '../logic.js';
import { ring, paceBar, cells, count, ICON, sc, burst, celebrate, toast, impactTag } from '../ui.js';
import { compoundChart } from '../charts.js';
import { pickEdge } from '../content.js';
import { sfx } from '../sound.js';
import { tallyCards } from '../totals.js';

const pctTxt = (v) => `${Math.round((v || 0) * 100)}%`;

export function render(ctx) {
  const t = today();
  const si = L.seasonInfo(), ov = L.overall(), cp = L.compound(), f = L.focusInfo();
  const rec = S.days[t];
  const hour = new Date().getHours();
  const slot = hour < S.settings.morningEnds ? 'morning' : 'night';
  const chainAll = L.checkinChain();
  let i = 0; const I = () => `style="--i:${i++}"`;

  // ----- season bar -----
  const ticks = si.warm ? '' : Array.from({ length: 11 }, (_, k) => `<span class="tick" style="left:${((k + 1) / 12) * 100}%"></span>`).join('');
  const season = `
  <section class="panel season enter" ${I()}>
    <div class="row"><span class="lbl">${si.warm ? 'WARM-UP · SEASON 1 STARTS JAN 1' : `SEASON ${si.year}`}</span>
      <span class="mono"><span class="big">${count(si.dayN)}</span> <span class="lbl">/ ${si.len}</span></span></div>
    <div class="sbar" style="--w:${(si.pct * 100).toFixed(2)}%"><i></i>${ticks}</div>
    ${si.warm
      ? `<p class="hint">Use these ${si.len} days to tune your setup. On Jan 1 everything restarts at Day 1. Your warm-up history stays saved.</p>`
      : `<div class="months">${Array.from({ length: 12 }, (_, k) => `<span>${monthName((parse(si.start).getMonth() + k) % 12)[0]}</span>`).join('')}</div>`}
  </section>`;

  // ----- identity -----
  const identity = S.identity.length ? `
  <section class="identity enter" ${I()} data-act="edit-identity">
    <span class="lbl">// I AM BECOMING</span>
    ${S.identity.map((x, k) => `<div class="idl"><span style="--i:${k}">${esc(x.text)}</span></div>`).join('')}
  </section>` : '';

  // ----- core gauges -----
  const scoreV = ov.score == null ? 0 : ov.score / 100;
  const core = `
  <section class="panel core enter" ${I()}>
    ${ring(scoreV, { size: 132, stroke: 7, cls: sc(ov.status), inner: `<div><div class="score-n">${ov.score == null ? '--' : count(Math.round(ov.score))}</div><div class="score-l ${sc(ov.status)}-t">${ov.label}</div></div>` })}
    <div class="meter" data-act="go-trends">
      <div class="lbl"><span>1% METER</span><span>${cp.n}D</span></div>
      <div class="x">${count(cp.value, 2, '×')}<small>/ ${cp.ideal.toFixed(2)}×</small></div>
      <div class="st ${sc(cp.status)}-t">${cp.label}</div>
      ${compoundChart(cp, true)}
      <div class="proj">${cp.n === 0 ? '1.01 × 365 DAYS' : si.warm ?`PACE → ${cp.projected.toFixed(1)}× / YR` : `PROJ. ${fmtShortEnd(si.end)} → ${cp.projected.toFixed(1)}×`} · GOAL ${cp.goal.toFixed(1)}×</div>
    </div>
    <div class="chips">
      <span class="chip ${chainAll.cracked ? 'cr' : ''}">${ICON.flame}${chainAll.count}D CHECK-IN CHAIN${chainAll.cracked ? ' ◇' : ''}</span>
      ${rec?.edge?.done ? '<span class="chip">⚡ EDGE CLEARED</span>' : ''}
    </div>
  </section>`;

  // ----- banners -----
  let banners = '';
  const lb = S.settings.lastBackup;
  const daysSinceBackup = lb ? diffDays(lb, t) : diffDays(S.settings.created, t);
  if (daysSinceBackup >= 7) banners += `<div class="banner enter" ${I()}><span>Backup due: ${lb ? `last one ${daysSinceBackup} days ago` : 'you haven\'t saved a backup yet'}.</span><button class="btn sm" data-act="backup">${ICON.download}SAVE</button></div>`;
  const dowN = parse(t).getDay();
  const wkToReflect = dowN === 0 ? weekStart(t) : dowN === 1 ? weekStart(addDays(t, -1)) : null;
  if (wkToReflect && !S.weeks[wkToReflect]?.saved) banners += `<div class="banner cy enter" ${I()}><span>${dowN === 0 ? 'It\'s Sunday.' : 'Last week\'s'} weekly review is ready. About 10 minutes.</span><button class="btn sm" data-act="go-week" data-w="${wkToReflect}">OPEN</button></div>`;

  // ----- CLOCK IN: hold to log wake time, then the morning checklist -----
  const wakeH = clockWake(), routH = clockRoutine();
  let clock = '';
  if (wakeH) {
    const wv = L.getVal(wakeH, t);
    const late = hour >= (S.settings.morningEnds ?? 15);
    const pi = L.pathInfo(wakeH);
    const stepTgt = pi.state === 'active' ? pi.today : wakeH.target;
    if (!wv && !late) {
      clock = `<section class="panel clock enter" ${I()}>
        <div class="lbl">${hour < 12 ? 'GOOD MORNING' : 'STILL WAKING UP?'} · ${stepTgt ? `${pi.state === 'active' ? "TODAY'S STEP" : 'GOAL'} ${esc(L.stepText(wakeH, stepTgt))}` : 'LOG YOUR WAKE TIME'}</div>
        <button class="clock-btn" data-hold="clock" aria-label="Hold to clock in">
          <svg viewBox="0 0 120 120" class="clock-ring"><circle cx="60" cy="60" r="54" class="trk"/><circle cx="60" cy="60" r="54" class="prog" pathLength="1"/></svg>
          <span class="clock-in"><span class="clock-now" data-now>${nowTxt()}</span><b>CLOCK IN</b><span class="sm">HOLD</span></span>
        </button>
        <button class="linkish" data-act="go-checkin" data-slot="morning">Woke up earlier? Set the time →</button>
      </section>`;
    } else if (wv) {
      const hit = wakeH.target ? L.isHit(wakeH, wv, t) : true;
      const items = routH?.items || [];
      const done = routH ? (L.getVal(routH, t) || []) : [];
      const all = items.length && items.every((it) => done.includes(it.id));
      const mins = Math.max(0, (new Date().getHours() * 60 + new Date().getMinutes()) - toMin(wv));
      if (!all || hour < 12) {
        clock = `<section class="panel clock on enter ${all ? 'done' : ''}" ${I()}>
          <div class="between"><span class="lbl">CLOCKED IN ${esc(fmtTime(wv))}</span>
            <span class="st-tag ${hit ? 'ok' : 'warn'}-t">${wakeH.target ? (hit ? 'ON STEP ✓' : `STEP WAS ${esc(L.stepText(wakeH, stepTgt))}`) : 'LOGGED'}</span></div>
          ${mins < 600 ? `<div class="awake">AWAKE <b>${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}</b></div>` : ''}
          ${routH && items.length ? `
            <div class="between" style="margin-top:12px"><span class="lbl">${esc(L.nameOf(routH))} · ${done.filter((d) => items.some((i) => i.id === d)).length}/${items.length}</span><button class="linkish" data-act="edit-routine">EDIT LIST</button></div>
            <div class="cl-list">${items.map((it, k) => `<button class="cl-item ${done.includes(it.id) ? 'on' : ''}" style="--i:${k}" data-act="cl-toggle" data-item="${it.id}"><span class="bx">${ICON.check}</span><span>${esc(it.text)}</span></button>`).join('')}</div>
            ${all ? `<p class="hint center" style="margin:10px 0 0">Morning locked. That's the hard part done.</p>` : ''}` : ''}
          <button class="linkish" data-act="clock-undo">Undo clock-in</button>
        </section>`;
      }
    }
  }

  // ----- check-in CTA -----
  const mDone = !!rec?.mDone, nDone = !!rec?.nDone;
  const slotItems = L.tracked().filter((h) => h.slot === slot);
  const filled = slotItems.filter((h) => L.hasVal(h, L.getVal(h, t))).length;
  const slotDone = slot === 'morning' ? mDone : nDone;
  const cta = `
  <section class="panel tap cta enter ${slotDone ? 'done' : ''}" ${I()} data-act="go-checkin" data-slot="${slot}">
    <div class="cta-ring">${ring(slotItems.length ? filled / slotItems.length : 0, { size: 54, stroke: 9, ticks: false, cls: slotDone ? 'ok' : '' })}</div>
    <div><h3>${slot === 'morning' ? 'MORNING' : 'NIGHT'} CHECK-IN</h3>
      <p>${slotDone ? 'Locked in. Tap to edit.' : `${filled}/${slotItems.length} logged · under 2 min`}</p>
      <p class="lbl" style="margin-top:6px">AM ${mDone ? '✓' : '○'} &nbsp; PM ${nDone ? '✓' : '○'}</p></div>
    <span class="go">${slotDone ? ICON.check : ICON.right}</span>
  </section>`;

  // ----- EDGE -----
  let edge = '';
  if (S.settings.edgeOn) {
    const e = rec?.edge || { level: S.settings.edgeLevel, roll: 0, done: false };
    const text = e.text || pickEdge(t, e.level, e.roll, S.settings.customEdges || []);
    edge = `
    <h2 class="sec">TODAY'S EDGE<span class="sec-r">+0.25% BONUS</span></h2>
    <section class="panel edge enter ${e.done ? 'done' : ''}" ${I()}>
      <div class="edge-top"><div class="seg"><button class="${e.level === 'slight' ? 'on' : ''}" data-act="edge-level" data-l="slight">SLIGHT</button><button class="${e.level === 'bold' ? 'on' : ''}" data-act="edge-level" data-l="bold">BOLD</button></div>
        <button class="icon-btn" data-act="edge-roll" aria-label="New challenge" ${e.done ? 'disabled' : ''}>${ICON.dice}</button></div>
      <div class="txt">${esc(text)}</div>
      <button class="toggle ${e.done ? 'on' : ''}" data-act="edge-done"><span class="bx">${ICON.tick}</span>${e.done ? 'EDGE CLEARED' : 'I DID IT'}</button>
    </section>`;
  }

  // ----- focus -----
  let focus = '';
  if (f) {
    const ch = L.habitChain(f.h);
    focus = `
    <h2 class="sec">FOCUS HABIT<span class="sec-r">DAY ${f.dayN}</span></h2>
    <section class="panel focus enter tap" ${I()} data-act="habit" data-id="${f.h.id}">
      <div class="between"><span class="lbl">BUILDING NOW · ONE AT A TIME</span><span class="streak ${ch.cracked ? 'cr' : ''}">${ICON.flame}${ch.count}${ch.cracked ? '◇' : ''}</span></div>
      <div class="f-name">${esc(f.h.icon || '')} ${esc(L.nameOf(f.h))}</div>
      <div class="f-meta"><span>${Math.min(f.dayN, 14)}/14 DAYS</span><span>${f.hits} HITS · ${f.ready ? 'READY' : f.dayN >= 14 ? `${f.needed} MORE TO GRADUATE` : `NEED ${L.CONFIG.focusHits}`}</span></div>
      ${cells(f.cells)}
      ${f.h.cue ? `<p class="cue"><b>When/then:</b> ${esc(f.h.cue)}${f.h.tiny ? `<br><b>Tiny version:</b> ${esc(f.h.tiny)}` : ''}</p>` : ''}
      <div class="auto"><div class="lbl"><span>AUTOMATIC IN ~66 DAYS</span><span>${pctTxt(f.auto)}</span></div>${paceBar(f.auto, { status: 'cal', thin: true })}</div>
      ${f.ready ? `<div class="ready"><div class="lbl ok-t">FOCUS COMPLETE · ${f.hits}/14</div><p class="hint" style="color:var(--tx)">This habit stays tracked. ${f.next ? `Next up: <b>${esc(L.nameOf(f.next))}</b>` : 'Your queue is empty. Add a habit in Settings.'}</p>
        <button class="btn ok wide mt" data-act="graduate">${f.next ? 'GRADUATE + START NEXT' : 'GRADUATE'}</button></div>` : ''}
    </section>`;
  } else {
    const nx = S.settings.queue[0] && S.habits.find((h) => h.id === S.settings.queue[0]);
    focus = `<h2 class="sec">FOCUS HABIT</h2><section class="panel enter" ${I()}><p class="hint">No focus habit right now.</p>
      ${nx ? `<button class="btn pri wide mt" data-act="start-focus" data-id="${nx.id}">START: ${esc(L.nameOf(nx))}</button>` : '<p class="hint">Add a habit to your queue in Settings.</p>'}</section>`;
  }

  // ----- challenges -----
  const chs = L.activeChallenges();
  const chal = chs.length ? `<h2 class="sec">CHALLENGES</h2>` + chs.map((c) => {
    const p = L.chPace(c);
    if (p.kind === 'ramp') {
      const left = Math.max(0, p.todayTarget - p.todayDone);
      const pt = p.part;
      const nextParts = pt ? [1, 2].map((k) => L.chPart(c, addDays(t, k))) : [];
      return `<section class="panel chal enter" ${I()}>
        <div class="c-top"><div><div class="c-name">${pt ? `${esc(pt.day)} DAY · ${esc(pt.name)}` : esc(c.name)}</div>
          <div class="lbl" style="margin-top:3px">${pt ? `${esc(c.name)} · ROUND ${pt.occ}` : `DAY ${p.dayN}`} · TARGET ${fmtNum(p.todayTarget)} ${esc(p.unit)}</div></div>
        <span class="st-tag ${sc(p.status)}-t">${p.label}</span></div>
        <div class="c-big">${count(p.todayDone)}<small> / ${fmtNum(p.todayTarget)}${left ? ` · ${fmtNum(left)} TO GO` : ' · CLEARED'}</small></div>
        ${paceBar(p.todayDone / p.todayTarget, { status: p.todayDone >= p.todayTarget ? 'on' : 'cal' })}
        <div class="sets">${p.sets.map((n) => `<button class="btn sm" data-act="rep" data-c="${c.id}" data-n="${n}">+${n}</button>`).join('')}<button class="btn sm" data-act="rep-custom" data-c="${c.id}">±</button></div>
        ${pt?.tip ? `<p class="hint">${esc(pt.tip)}</p>` : ''}
        <div class="c-foot"><span>${pt ? `NEXT: ${nextParts.map((x) => `${esc(x.day)} ${fmtNum(L.chTarget(c, addDays(t, nextParts.indexOf(x) + 1)))}`).join(' → ')}` : `SEASON ${fmtNum(p.total)} ${esc(p.unit)}`}</span><span>${pt ? `${esc(pt.day)} PACE` : `PACE ${fmtNum(p.expected)}`}</span></div>
      </section>`;
    }
    return `<section class="panel chal enter" ${I()}>
      <div class="c-top"><div><div class="c-name">${esc(c.name)}</div><div class="lbl" style="margin-top:3px">DAY ${p.dayN} / ${p.len} · ${p.doneN} DONE</div></div><span class="st-tag ${sc(p.status)}-t">${p.label}</span></div>
      <div class="mt">${paceBar(p.doneN / p.len, { marker: p.dayN / p.len, status: p.status })}</div>
      ${p.finished ? '' : `<button class="toggle mt ${p.todayDone ? 'on' : ''}" data-act="ch-daily" data-c="${c.id}"><span class="bx">${ICON.tick}</span>${p.todayDone ? 'DONE TODAY' : 'MARK TODAY'}</button>`}
    </section>`;
  }).join('') : '';

  // ----- habits -----
  const habits = L.targeted();
  const hrows = habits.map((h, k) => {
    const p = L.habitPace(h), ch = L.habitChain(h);
    const r7 = p.r7 ? `${p.r7.hits}/${p.r7.cnt}` : '--';
    const r30 = p.r30 ? pctTxt(p.r30.rate) : '--';
    return `<div class="hrow enter" ${I()} data-act="habit" data-id="${h.id}">
      <span class="ico">${esc(h.icon || '•')}</span>
      <span class="nm">${esc(L.nameOf(h))}${h.status === 'focus' ? '<span class="fx">FOCUS</span>' : ''}</span>
      <span class="meta">${ch.count ? `<span class="streak ${ch.cracked ? 'cr' : ''}">${ICON.flame}${ch.count}</span>` : ''}<span class="${sc(p.status)}-t">${p.label}</span></span>
      <div class="sub-line"><span class="rank">#${k + 1}</span>${impactTag(h)}<span class="pct">${(() => { const pi = L.pathInfo(h); return pi.state === 'active' ? `<span class="step-chip ${sc(pi.status)}-t">${esc(L.stepText(h, pi.today))}</span>` : ''; })()}7D ${r7}${L.pathInfo(h).state === 'active' ? '' : ` · 30D ${r30}`}</span></div>
      <div class="bar-line">${paceBar(p.fill, { status: p.status, target: p.target })}</div>
    </div>`;
  }).join('');

  // ----- milestones -----
  const ms = S.milestones.map((m) => {
    const p = L.msPace(m);
    const nums = m.kind === 'checklist'
      ? `${m.steps.filter((s) => s.done).length}/${m.steps.length} STEPS`
      : `${fmtNum(L.msCurrent(m))} / ${fmtNum(m.goal)} ${esc(m.unit || '')}`;
    return `<section class="panel ms tap enter" ${I()} data-act="milestone" data-id="${m.id}">
      <div class="ms-top"><div class="ms-name"><span class="ico">${esc(m.icon || '◇')}</span>${esc(L.nameOf(m))}</div><span class="st-tag ${sc(p.status)}-t">${p.label}</span></div>
      ${paceBar(p.pct, { marker: p.status === 'done' ? null : p.elapsed, status: p.status })}
      <div class="ms-nums"><span>${nums} · ${pctTxt(p.pct)}</span><span>${p.daysLeft >= 0 ? `${p.daysLeft}D LEFT` : 'PAST DUE'} · ▼ PACE ${pctTxt(p.elapsed)}</span></div>
    </section>`;
  }).join('');

  const html = `
  <header class="top">
    <div class="brand"><div class="logo"><i></i><i></i><b></b></div>${esc(S.settings.appName)}</div>
    <div class="top-r"><span class="date-chip">${fmtDate(t)}</span>
      <button class="icon-btn" data-act="reveal" aria-label="Show private names">${L.ui.reveal ? ICON.eye : ICON.eyeoff}</button>
      <button class="icon-btn" data-act="sound" aria-label="Sound">${S.settings.sound ? ICON.sound : ICON.mute}</button></div>
  </header>
  ${tickerHTML(si, cp)}
  ${identity}${season}${clock}${core}${banners}${cta}${tallyTile(t, I)}${edge}${focus}${chal}
  <h2 class="sec">HABITS · BY IMPACT<span class="sec-r">MOST → LEAST</span></h2>
  <div class="hl">${hrows || '<p class="hint">No habits yet.</p>'}</div>
  <h2 class="sec">MILESTONES<span class="sec-r">▼ = WHERE YOU SHOULD BE</span></h2>
  ${ms}
  <button class="btn wide enter" ${I()} data-act="new-milestone">${ICON.plus}ADD MILESTONE</button>
  <div class="spacer"></div>`;

  return { html, mount: (root) => mount(root, ctx) };
}

/** a sports-style ticker of live numbers under the header */
function tickerHTML(si, cp) {
  const items = [`${si.warm ? 'WARM-UP' : `SEASON ${si.year}`} · DAY <b>${si.dayN}</b>`, `1% CURVE <b>${cp.value.toFixed(3)}×</b>`];
  const w = S.habits.find((h) => h.id === 'wake');
  const pi = w && L.pathInfo(w);
  if (pi?.state === 'active') items.push(`WAKE STEP <b>${esc(L.stepText(w, pi.today))}</b>`);
  tallyCards('all').cards.slice(0, 4).forEach((c) => items.push(`${esc(c.unit)} <b>${c.big.toLocaleString()}</b>`));
  items.push('1.01<sup>365</sup> = <b>37.8×</b>', 'NEVER MISS TWICE');
  const run = items.map((x) => `<span>${x}</span><span><i>✦</i></span>`).join('');
  return `<div class="ticker" aria-hidden="true" style="--tlen:${items.length * 4.5}s"><div class="tk">${run}${run}</div></div>`;
}

/** one rotating headline from THE TALLY (changes daily) */
function tallyTile(t, I) {
  const { cards } = tallyCards('all');
  const c = cards.filter((x) => x.eq || x.sub);
  if (!c.length) return '';
  const pick = c[parse(t).getDate() % c.length];
  return `<section class="panel tap tally-tile enter" ${I()} data-act="go-trends"><span class="tc-ico">${pick.icon}</span><div><div class="tt-big">${pick.big.toLocaleString()} <span>${pick.unit.toLowerCase()}</span></div><div class="tt-eq">${pick.eq || pick.sub}</div></div><span class="go">${ICON.right}</span></section>`;
}

function fmtShortEnd(s) { const d = parse(s); return `${monthName(d.getMonth())} ${d.getDate()}`; }

function clockWake() { return S.habits.find((h) => h.id === 'wake' && L.LIVE.includes(h.status)) || L.tracked().find((h) => h.slot === 'morning' && h.type === 'time'); }
function clockRoutine() { return S.habits.find((h) => h.id === 'routine' && L.LIVE.includes(h.status)) || L.tracked().find((h) => h.slot === 'morning' && h.type === 'checklist'); }
function nowTxt() { return fmtTime(nowHM()); }

/** press-and-hold clock-in button: fills the ring, commits after HOLD_MS */
function mountClock(root, ctx, t) {
  const btn = root.querySelector('[data-hold="clock"]');
  if (!btn) return;
  const HOLD_MS = 800;
  let timer = null;
  const tick = setInterval(() => { const n = root.querySelector('[data-now]'); if (!n || !n.isConnected) return clearInterval(tick); n.textContent = nowTxt(); }, 15000);
  const cancel = () => { clearTimeout(timer); timer = null; btn.classList.remove('holding'); };
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    btn.classList.add('holding'); sfx.tap();
    if (navigator.vibrate) navigator.vibrate(10);
    timer = setTimeout(async () => {
      timer = null;
      const w = clockWake(); if (!w) return;
      const r = day(t); r.v[w.id] = nowHM(); saveDay(t);
      if (L.autoStartRamps(t)) await saveMeta('habits');
      btn.classList.remove('holding'); btn.classList.add('fired');
      if (navigator.vibrate) navigator.vibrate([20, 40, 30]);
      sfx.complete(); burst(btn);
      const hit = w.target ? L.isHit(w, r.v[w.id], t) : true;
      toast(hit ? `Clocked in ${fmtTime(r.v[w.id])}. On step.` : `Clocked in ${fmtTime(r.v[w.id])}. Tomorrow's step is close, you'll get it.`);
      setTimeout(() => ctx.refresh(), 650);
    }, HOLD_MS);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, () => { if (timer) cancel(); }));
}

function mount(root, ctx) {
  const t = today();
  mountClock(root, ctx, t);
  root.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const a = el.dataset.act;
    const rec = () => day(t);
    switch (a) {
      case 'go-checkin': sfx.nav(); ctx.go('checkin', { slot: el.dataset.slot }); break;
      case 'go-trends': sfx.nav(); ctx.go('trends'); break;
      case 'cl-toggle': {
        const h = clockRoutine(); if (!h) break;
        const r = rec(); const cur = Array.isArray(r.v[h.id]) ? [...r.v[h.id]] : [];
        const id = el.dataset.item; const on = !cur.includes(id);
        const next = on ? [...cur, id] : cur.filter((x) => x !== id);
        if (next.length) r.v[h.id] = next; else delete r.v[h.id];
        saveDay(t);
        el.classList.toggle('on', on);
        if (on) { sfx.check(); burst(el.querySelector('.bx')); } else sfx.uncheck();
        const all = (h.items || []).every((it) => next.includes(it.id));
        if (all && on) { if (L.autoStartRamps(t)) saveMeta('habits'); setTimeout(() => celebrate('MORNING LOCKED', 'Routine complete', '✓'), 250); setTimeout(() => ctx.refresh(), 900); }
        else setTimeout(() => ctx.refresh(), 350);
        break;
      }
      case 'edit-routine': { const h = clockRoutine(); if (h) { sfx.tap(); ctx.editHabit(h.id); } break; }
      case 'clock-undo': {
        const w = clockWake(); if (!w) break;
        if (!confirm('Undo clock-in? Your wake time for today will be cleared.')) break;
        delete rec().v[w.id]; saveDay(t); sfx.uncheck(); ctx.refresh(); break;
      }
      case 'go-week': sfx.nav(); ctx.go('week', { week: el.dataset.w }); break;
      case 'edit-identity': sfx.nav(); ctx.go('settings', { open: 'identity' }); break;
      case 'habit': sfx.tap(); ctx.openHabit(el.dataset.id); break;
      case 'milestone': sfx.tap(); ctx.openMilestone(el.dataset.id); break;
      case 'new-milestone': sfx.tap(); ctx.editMilestone(null); break;
      case 'backup': ctx.exportData(); break;
      case 'reveal': L.ui.reveal = !L.ui.reveal; sfx.tap(); ctx.refresh(); break;
      case 'sound': S.settings.sound = !S.settings.sound; await saveMeta('settings'); sfx.check(); ctx.refresh(); break;
      case 'edge-level': {
        const r = rec(); const e0 = r.edge || { roll: 0, done: false };
        r.edge = { ...e0, level: el.dataset.l, text: null, done: false };
        S.settings.edgeLevel = el.dataset.l; saveMeta('settings');
        saveDay(t); sfx.tap(); ctx.refresh(); break;
      }
      case 'edge-roll': {
        const r = rec(); const e0 = r.edge || { level: S.settings.edgeLevel, roll: 0, done: false };
        if (e0.done) break;
        r.edge = { ...e0, roll: (e0.roll || 0) + 1, text: null };
        saveDay(t); sfx.nav(); ctx.refresh(); break;
      }
      case 'edge-done': {
        const r = rec(); const e0 = r.edge || { level: S.settings.edgeLevel, roll: 0, done: false };
        const text = e0.text || pickEdge(t, e0.level, e0.roll, S.settings.customEdges || []);
        r.edge = { ...e0, text, done: !e0.done };
        saveDay(t);
        if (r.edge.done) { burst(el); sfx.complete(); await celebrate('EDGE CLEARED', '+0.25% ON TODAY'); } else sfx.uncheck();
        ctx.refresh(); break;
      }
      case 'rep': case 'rep-custom': {
        const c = S.challenges.find((x) => x.id === el.dataset.c);
        let n = Number(el.dataset.n);
        if (a === 'rep-custom') { const v = prompt(`Add how many ${L.chPart(c, t)?.unit || c.unit}? (use a minus sign to remove)`, '10'); if (v == null) return; n = parseInt(v, 10); if (!n) return; }
        const r = rec(); r.ch = r.ch || {};
        const before = r.ch[c.id] || 0; r.ch[c.id] = Math.max(0, before + n);
        saveDay(t);
        const tgt = L.chTarget(c, t);
        if (before < tgt && r.ch[c.id] >= tgt) { burst(el); sfx.complete(); await celebrate('TARGET CLEARED', `${r.ch[c.id]} ${(L.chPart(c, t)?.unit || c.unit).toUpperCase()} TODAY`, String(r.ch[c.id])); }
        else { sfx.rep(); burst(el); }
        ctx.refresh(); break;
      }
      case 'ch-daily': {
        const c = S.challenges.find((x) => x.id === el.dataset.c);
        const r = rec(); r.ch = r.ch || {}; r.ch[c.id] = !(r.ch[c.id] === true);
        saveDay(t); if (r.ch[c.id]) { burst(el); sfx.check(); } else sfx.uncheck();
        ctx.refresh(); break;
      }
      case 'graduate': {
        const prev = L.focusInfo();
        L.graduate(); L.autoStartRamps(t); await saveMeta('habits'); await saveMeta('settings');
        sfx.graduate(); await celebrate('HABIT BUILT', `${L.nameOf(prev.h)} → AUTOPILOT`);
        const nf = L.focusInfo(); if (nf) toast(`New focus: ${L.nameOf(nf.h)}`);
        ctx.refresh(); break;
      }
      case 'start-focus': L.setFocus(el.dataset.id); await saveMeta('habits'); await saveMeta('settings'); sfx.check(); ctx.refresh(); break;
    }
  });
}
