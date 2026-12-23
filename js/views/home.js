// HOME — identity, overall score, 1% meter, check-in, EDGE, focus, challenges, habits, milestones.
import { S, day, saveDay, saveMeta } from '../db.js';
import { today, fmtDate, esc, fmtNum, diffDays, monthName, parse, addDays, weekStart, nowHM, fmtTime, toMin } from '../util.js';
import * as L from '../logic.js';
import { ring, paceBar, cells, count, ICON, sc, burst, celebrate, toast, impactTag, hIcon } from '../ui.js';
import { compoundChart } from '../charts.js';
import { pickEdge } from '../content.js';
import { sfx } from '../sound.js';
import { tallyCards } from '../totals.js';
import * as M from '../morning.js';
import * as TD from '../today.js';

const pctTxt = (v) => `${Math.round((v || 0) * 100)}%`;

export function render(ctx) {
  const t = today();
  const si = L.seasonInfo(), ov = L.overall(), cp = L.compound(), f = L.focusInfo();
  const rec = S.days[t];
  const hour = new Date().getHours();
  const slot = hour < S.settings.morningEnds ? 'morning' : 'night';
  const chainAll = L.checkinChain();
  let i = 0; const I = () => `style="--i:${i++}"`;

  // ----- season: one plain line under the header -----
  const season = `<p class="season-line enter" ${I()}>${si.warm ? `Warm-up · day ${si.dayN} of ${si.len} · the real year starts Jan 1` : `Day ${si.dayN} of ${si.len}`}</p>`;

  // ----- identity -----
  const identity = S.identity.length ? `
  <section class="identity enter" ${I()} data-act="edit-identity">
    <span class="lbl">WHO I'M BECOMING</span>
    ${S.identity.map((x, k) => `<div class="idl"><span style="--i:${k}">${esc(x.text)}</span></div>`).join('')}
  </section>` : '';

  // ----- today: one plain number -----
  const allT = L.tracked().filter((h) => h.type !== 'text' && h.type !== 'sleep');
  const doneT = allT.filter((h) => L.hasVal(h, L.getVal(h, t))).length;
  const scoreWords = ov.score == null ? 'Your score shows up after 3 days of logging.'
    : ov.status === 'on' ? 'You\'re on track. Keep it boring.' : ov.status === 'slip' ? 'Slipping a little. One good day fixes it.' : 'Behind. Just do today, not everything.';
  const core = `
  <section class="panel today-card tap enter" ${I()} data-act="go-trends">
    ${ring(allT.length ? doneT / allT.length : 0, { size: 84, stroke: 10, ticks: false, cls: doneT === allT.length ? 'ok' : '', inner: `<div class="score-n sm">${doneT}<small>/${allT.length}</small></div>` })}
    <div class="tc-txt"><h3 class="card-h">TODAY</h3>
      <p><b>${doneT}</b> of ${allT.length} things logged today.</p>
      <p class="${sc(ov.status)}-t">${ov.score == null ? '' : `Score ${Math.round(ov.score)}/100 · `}${scoreWords}</p>
      <p class="lbl">${ICON.flame} ${chainAll.count}-day logging streak</p></div>
  </section>`;

  // ----- banners -----
  let banners = '';
  const lb = S.settings.lastBackup;
  const daysSinceBackup = lb ? diffDays(lb, t) : diffDays(S.settings.created, t);
  if (daysSinceBackup >= 7) banners += `<div class="banner enter" ${I()}><span>Backup due: ${lb ? `last one ${daysSinceBackup} days ago` : 'you haven\'t saved a backup yet'}.</span><button class="btn sm" data-act="backup">${ICON.download}SAVE</button></div>`;
  const dowN = parse(t).getDay();
  const wkToReflect = dowN === 0 ? weekStart(t) : dowN === 1 ? weekStart(addDays(t, -1)) : null;
  if (wkToReflect && !S.weeks[wkToReflect]?.saved) banners += `<div class="banner cy enter" ${I()}><span>${dowN === 0 ? 'It\'s Sunday. Your' : 'Last week\'s'} weekly review is ready. About 10 minutes.</span><button class="btn sm" data-act="go-week" data-w="${wkToReflect}">OPEN</button></div>`;

  // ----- morning / tonight -----
  const mode = M.which();
  const clock = mode === 'morning' ? M.morningCard(t) : mode === 'night' ? M.nightCard(t, !!S.days[M.nightDate()]?.nDone) : '';

  // ----- check-in CTA -----
  const mDone = !!rec?.mDone, nDone = !!rec?.nDone;
  const slotItems = L.tracked().filter((h) => h.slot === slot);
  const filled = slotItems.filter((h) => L.hasVal(h, L.getVal(h, t))).length;
  const slotDone = slot === 'morning' ? mDone : nDone;
  const cta = `
  <section class="panel tap cta enter ${slotDone ? 'done' : ''}" ${I()} data-act="go-checkin" data-slot="${slot}">
    <div class="cta-ring">${ring(slotItems.length ? filled / slotItems.length : 0, { size: 54, stroke: 9, ticks: false, cls: slotDone ? 'ok' : '' })}</div>
    <div><h3>${slot === 'morning' ? 'MORNING' : 'NIGHT'} CHECK-IN</h3>
      <p>${slotDone ? 'Done. Tap to change.' : `${filled} of ${slotItems.length} done · about 2 min`}</p></div>
    <span class="go">${slotDone ? ICON.check : ICON.right}</span>
  </section>`;

  // ----- EDGE -----
  let edge = '';
  if (S.settings.edgeOn) {
    const e = rec?.edge || { level: S.settings.edgeLevel, roll: 0, done: false };
    const text = e.text || pickEdge(t, e.level, e.roll, S.settings.customEdges || []);
    edge = `
    <h2 class="sec">BONUS CHALLENGE<span class="sec-r">OPTIONAL</span></h2>
    <section class="panel edge enter ${e.done ? 'done' : ''}" ${I()}>
      <div class="edge-top"><div class="seg"><button class="${e.level === 'slight' ? 'on' : ''}" data-act="edge-level" data-l="slight">SLIGHT</button><button class="${e.level === 'bold' ? 'on' : ''}" data-act="edge-level" data-l="bold">BOLD</button></div>
        <button class="icon-btn" data-act="edge-roll" aria-label="New challenge" ${e.done ? 'disabled' : ''}>${ICON.dice}</button></div>
      <div class="txt">${esc(text)}</div>
      <button class="toggle ${e.done ? 'on' : ''}" data-act="edge-done"><span class="bx">${ICON.tick}</span>${e.done ? 'DONE' : 'I DID IT'}</button>
    </section>`;
  }

  // ----- focus -----
  let focus = '';
  if (f) {
    const ch = L.habitChain(f.h);
    focus = `
    <h2 class="sec">BUILDING NOW<span class="sec-r">DAY ${f.dayN} OF 14</span></h2>
    <section class="panel focus enter tap" ${I()} data-act="habit" data-id="${f.h.id}">
      <div class="between"><span class="lbl">ONE AT A TIME</span><span class="streak ${ch.cracked ? 'cr' : ''}">${ICON.flame}${ch.count}${ch.cracked ? '*' : ''}</span></div>
      <div class="f-name"><span class="f-ico">${hIcon(f.h)}</span>${esc(L.nameOf(f.h))}</div>
      <div class="f-meta"><span>Done ${f.hits} ${f.hits === 1 ? 'time' : 'times'}</span><span>${f.ready ? 'Ready for the next one' : `${Math.max(0, L.CONFIG.focusHits - f.hits)} more to lock it in`}</span></div>
      ${cells(f.cells)}
      ${f.h.cue ? `<p class="cue"><b>The plan:</b> ${esc(f.h.cue)}${f.h.tiny ? `<br><b>Bad day? Just:</b> ${esc(f.h.tiny)}` : ''}</p>` : ''}
      <div class="auto"><div class="lbl"><span>HOW AUTOMATIC IT IS</span><span>${pctTxt(f.auto)}</span></div>${paceBar(f.auto, { status: 'cal', thin: true })}</div>
      ${f.ready ? `<div class="ready"><div class="lbl ok-t">FOCUS COMPLETE · ${f.hits}/14</div><p class="hint" style="color:var(--tx)">This habit stays tracked. ${f.next ? `Next up: <b>${esc(L.nameOf(f.next))}</b>` : 'Your queue is empty. Add a habit in Settings.'}</p>
        <button class="btn ok wide mt" data-act="graduate">${f.next ? 'GRADUATE + START NEXT' : 'GRADUATE'}</button></div>` : ''}
    </section>`;
  } else {
    const nx = S.settings.queue[0] && S.habits.find((h) => h.id === S.settings.queue[0]);
    focus = `<h2 class="sec">BUILDING NOW</h2><section class="panel enter" ${I()}><p class="hint">No focus habit right now.</p>
      ${nx ? `<button class="btn pri wide mt" data-act="start-focus" data-id="${nx.id}">START: ${esc(L.nameOf(nx))}</button>` : '<p class="hint">Add a habit to your queue in Settings.</p>'}</section>`;
  }

  // ----- challenges -----
  const chs = L.activeChallenges();
  const chal = chs.length ? `<h2 class="sec">TODAY'S WORKOUT</h2>` + chs.map((c) => {
    const p = L.chPace(c);
    if (p.kind === 'ramp') {
      const left = Math.max(0, p.todayTarget - p.todayDone);
      const pt = p.part;
      const nextParts = pt ? [1, 2].map((k) => L.chPart(c, addDays(t, k))) : [];
      return `<section class="panel chal enter" ${I()}>
        <div class="c-top"><div><div class="c-name">${pt ? `${esc(pt.day)} DAY · ${esc(pt.name)}` : esc(c.name)}</div>
          <div class="lbl" style="margin-top:3px">${pt ? `${esc(c.name)} · ROUND ${pt.occ}` : `DAY ${p.dayN}`} · TARGET ${fmtNum(p.todayTarget)} ${esc(p.unit)}</div></div>
        <span class="st-tag ${sc(p.status)}-t">${p.label}</span></div>
        <div class="c-big">${count(p.todayDone)}<small> / ${fmtNum(p.todayTarget)}${left ? ` · ${fmtNum(left)} left` : ' · done'}</small></div>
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
      <span class="ico">${hIcon(h)}</span>
      <span class="nm">${esc(L.nameOf(h))}${h.status === 'focus' ? '<span class="fx">FOCUS</span>' : ''}</span>
      <span class="meta">${ch.count ? `<span class="streak ${ch.cracked ? 'cr' : ''}">${ICON.flame}${ch.count}</span>` : ''}<span class="${sc(p.status)}-t">${p.label}</span></span>
      <div class="sub-line"><span class="rank">#${k + 1}</span>${impactTag(h)}<span class="pct">${(() => { const pi = L.pathInfo(h); return pi.state === 'active' ? `<span class="step-chip ${sc(pi.status)}-t">today: ${esc(L.stepText(h, pi.today))}</span>` : ''; })()}${p.r7 ? `${p.r7.hits} of last ${p.r7.cnt} days` : 'not logged yet'}</span></div>
      <div class="bar-line">${TD.habitSpark(h)}</div>
    </div>`;
  }).join('');

  // ----- milestones -----
  const ms = S.milestones.map((m) => {
    const p = L.msPace(m);
    const nums = m.kind === 'checklist'
      ? `${m.steps.filter((s) => s.done).length}/${m.steps.length} STEPS`
      : `${fmtNum(L.msCurrent(m))} / ${fmtNum(m.goal)} ${esc(m.unit || '')}`;
    return `<section class="panel ms tap enter" ${I()} data-act="milestone" data-id="${m.id}">
      <div class="ms-top"><div class="ms-name"><span class="ico">${hIcon(m.icon || 'flag')}</span>${esc(L.nameOf(m))}</div><span class="st-tag ${sc(p.status)}-t">${p.label}</span></div>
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
  ${season}${clock}${TD.todayList(t)}${TD.catchUpPanel(t)}${banners}${TD.runPanel(t)}${chal}${focus}
  <h2 class="sec">YOUR HABITS<span class="sec-r">MOST IMPORTANT FIRST</span></h2>
  <div class="hl">${hrows || '<p class="hint">No habits yet.</p>'}</div>
  ${tallyTile(t, I)}${identity}${edge}
  <h2 class="sec">BIG GOALS<span class="sec-r">▼ = WHERE YOU SHOULD BE BY NOW</span></h2>
  ${ms}
  <button class="btn wide enter" ${I()} data-act="new-milestone">${ICON.plus}ADD A BIG GOAL</button>
  <div class="spacer"></div>`;

  return { html, mount: (root) => mount(root, ctx) };
}

/** one rotating headline from THE TALLY (changes daily) */
function tallyTile(t, I) {
  const { cards } = tallyCards('all');
  const c = cards.filter((x) => x.eq || x.sub);
  if (!c.length) return '';
  const pick = c[parse(t).getDate() % c.length];
  return `<section class="panel tap tally-tile enter" ${I()} data-act="go-trends"><span class="tc-ico">${hIcon(pick.icon)}</span><div><div class="tt-big">${pick.big.toLocaleString()} <span>${pick.unit.toLowerCase()}</span></div><div class="tt-eq">${pick.eq || pick.sub}</div></div><span class="go">${ICON.right}</span></section>`;
}

function fmtShortEnd(s) { const d = parse(s); return `${monthName(d.getMonth())} ${d.getDate()}`; }

function clockRoutine() { return S.habits.find((h) => h.id === 'routine' && L.LIVE.includes(h.status)) || L.tracked().find((h) => h.slot === 'morning' && h.type === 'checklist'); }

function mount(root, ctx) {
  const t = today();
  M.mountInputs(root, ctx);
  setTimeout(() => TD.checkPerfect(), 700);
  root.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const a = el.dataset.act;
    if (await M.handle(a, el, ctx)) return;
    if (await TD.handle(a, el, ctx)) return;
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
        if (all && on) { if (L.autoStartRamps(t)) saveMeta('habits'); const full = M.finishCheck(t); setTimeout(() => celebrate(full ? 'MORNING DONE' : 'FIRST THINGS DONE', full ? 'You got up. That\'s the win.' : 'The hard part is over'), 250); setTimeout(() => ctx.refresh(), 900); }
        else setTimeout(() => ctx.refresh(), 350);
        break;
      }
      case 'edit-routine': { const h = clockRoutine(); if (h) { sfx.tap(); ctx.editHabit(h.id); } break; }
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
