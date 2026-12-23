// SETTINGS — edit everything without touching code.
import { S, saveMeta, eraseAll } from '../db.js';
import { today, esc, uid, fmtShort, diffDays } from '../util.js';
import * as L from '../logic.js';
import { ICON, toast, $, impactTag, hIcon } from '../ui.js';
import { PLAYBOOK } from '../content.js';
import { SCHEMA } from '../defaults.js';
import { sfx } from '../sound.js';
import * as Sync from '../sync.js';

let openSec = null;

function wallB() {
  const c = S.settings.sync || {};
  if (Sync.isOn()) {
    const ago = c.last ? Math.round((Date.now() - new Date(c.last)) / 60000) : null;
    return `<p class="hint" style="margin-top:0">On. Every time you log something, your computer wallpaper updates within a few minutes.</p>
    <div class="sw"><div><div class="sw-t">Last sent</div><div class="sw-d">${c.err ? esc(c.err) : ago == null ? 'Not yet' : ago < 1 ? 'Just now' : ago < 60 ? `${ago} min ago` : `${Math.round(ago / 60)} h ago`}</div></div><button class="btn sm" data-act="wall-send">SEND NOW</button></div>
    <div class="sub-l" style="margin-top:14px">YOUR WALLPAPER LINK (PASTE THIS INTO LIVELY)</div>
    <div class="wall-link" id="wall-link">${esc(Sync.wallLink())}</div>
    <div class="g2 mt"><button class="btn pri" data-act="wall-copy">${ICON.check}COPY LINK</button><button class="btn" data-act="wall-share">SEND TO MYSELF</button></div>
    <button class="linkish mt" data-act="wall-off">Turn off wallpaper sync</button>`;
  }
  return `<p class="hint" style="margin-top:0">Show today's list, your lights-out countdown and your week on your computer's desktop. Free. Your data goes to a private gist on your own GitHub account.</p>
    <ol class="wall-steps">
      <li>Tap <a class="linkish" style="padding:0;min-height:0;display:inline" href="https://github.com/settings/tokens/new?scopes=gist&amp;description=VECTOR" target="_blank" rel="noopener"><b>Make my GitHub key</b></a> (opens GitHub in your browser, sign in if asked).</li>
      <li>Set Expiration to <b>No expiration</b>. Leave <b>gist</b> ticked. Scroll down and tap <b>Generate token</b>.</li>
      <li>Copy the key it shows (starts with ghp_) and paste it below.</li>
    </ol>
    <input class="in" id="wall-key" type="password" autocomplete="off" placeholder="Paste your GitHub key">
    <button class="btn pri wide mt" data-act="wall-on">CONNECT</button>
    <p class="hint">The key stays on this phone. It is never sent to the wallpaper.</p>`;
}
const STATUS_ORDER = ['focus', 'active', 'built', 'queued', 'paused'];

export function render(ctx, params = {}) {
  if (params.open) openSec = params.open;
  const s = S.settings;
  const sec = (key, icon, title, body) => `<details class="set enter" data-sec="${key}" ${openSec === key ? 'open' : ''}><summary><span class="s-ico">${hIcon(icon)}</span>${title}</summary><div class="set-b">${body}</div></details>`;
  const sw = (key, title, desc, on) => `<div class="sw"><div><div class="sw-t">${title}</div>${desc ? `<div class="sw-d">${desc}</div>` : ''}</div><button class="switch ${on ? 'on' : ''}" data-set="${key}"></button></div>`;
  const f = L.focusInfo();

  const identity = `<div class="ed-list" id="idl">${S.identity.map((x) => `<div class="ed-item" style="grid-template-columns:1fr auto" data-id="${x.id}"><input class="in" value="${esc(x.text)}" data-idt><button class="mini-btn" data-act="id-del">${ICON.trash}</button></div>`).join('')}</div>
    <button class="btn sm mt" data-act="id-add">${ICON.plus}ADD LINE</button><p class="hint">These show at the top of Home. Saved as you type.</p>`;

  const queue = S.settings.queue.map((id) => S.habits.find((h) => h.id === id)).filter(Boolean);
  const focusB = `
    <div class="sw"><div><div class="sw-t">${f ? esc(L.nameOf(f.h)) : 'No focus habit'}</div><div class="sw-d">${f ? `Day ${f.dayN} · ${f.hits}/14 hits · graduate at ${L.CONFIG.focusHits}/14` : 'Pick one from the queue'}</div></div><span class="stag focus">FOCUS</span></div>
    <div class="sub-l" style="margin-top:16px">QUEUE · NEXT HABITS, ONE AT A TIME</div>
    ${queue.length ? queue.map((h, i) => `<div class="q-item" data-id="${h.id}"><span class="n">${i + 1}</span><span>${esc(L.nameOf(h))}</span><span class="flex"><button class="mini-btn" data-act="q-up">${ICON.up}</button><button class="mini-btn" data-act="q-down">${ICON.down}</button></span><button class="btn sm" data-act="q-start">START</button></div>`).join('') : '<p class="hint">Queue is empty. Set a habit\'s status to "Queued" to add it.</p>'}
    ${queue.length > 1 ? `<button class="btn sm qsort" data-act="q-sort">SORT QUEUE BY IMPACT</button>` : ''}
    <p class="hint">Why one at a time: habits take ~66 days to become automatic, and starting several at once is how people burn out. Focus lasts 14 days and graduates at 11/14 hits. START swaps a habit in now.</p>`;

  const habits = [...S.habits].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (b.target ? 1 : 0) - (a.target ? 1 : 0) || L.byImpact(a, b)).map((h) => `
    <div class="hm-item" data-act="edit-habit" data-id="${h.id}"><span class="ico">${hIcon(h)}</span><div><div class="t">${esc(L.nameOf(h))}</div><div class="d">${h.target ? `${impactTag(h)} · ` : ''}${h.slot.toUpperCase()} · ${L.targetText(h)}${h.ramp ? ` · PATH ${h.ramp.days}D` : ''}</div></div><span class="stag ${h.status}">${h.status.toUpperCase()}</span></div>`).join('');

  const ms = S.milestones.map((m) => `<div class="hm-item" data-act="edit-ms" data-id="${m.id}"><span class="ico">${hIcon(m.icon || 'flag')}</span><div><div class="t">${esc(L.nameOf(m))}</div><div class="d">${m.kind.toUpperCase()} · DUE ${fmtShort(m.due)}</div></div><span class="stag">${L.msPace(m).label}</span></div>`).join('');

  const chal = S.challenges.map((c) => `
    <div class="sw" style="align-items:flex-start"><div style="flex:1"><div class="sw-t">${esc(c.name)}</div><div class="sw-d">${esc(c.about || '')}</div>
      ${c.kind === 'ramp' && c.enabled ? `<div class="g2 mt"><div class="fg"><label>Scale</label><select class="in" data-ch="${c.id}" data-k="mult">${[0.25, 0.5, 1, 1.5, 2].map((v) => `<option value="${v}" ${Number(c.mult) === v ? 'selected' : ''}>${v}× (day 100 = ${Math.round((Number(c.base) + 100 * c.perDay) * v)})</option>`).join('')}</select></div>
        <div class="fg"><label>Max per day (0 = none)</label><input class="in" type="number" inputmode="numeric" data-ch="${c.id}" data-k="cap" value="${c.cap || 0}"></div></div>` : ''}
      ${c.kind === 'split' && c.enabled ? `<div class="fg mt"><label>Scale everything</label><select class="in" data-ch="${c.id}" data-k="mult">${[0.5, 0.75, 1, 1.25, 1.5].map((v) => `<option value="${v}" ${Number(c.mult) === v ? 'selected' : ''}>${v}×</option>`).join('')}</select></div>
        ${c.parts.map((p, i) => `<div class="sub-l">${esc(p.day)} DAY</div>
          <div class="fg"><input class="in" data-part="${i}" data-ch="${c.id}" data-k="name" value="${esc(p.name)}"></div>
          <div class="g3"><div class="fg"><label>Start reps</label><input class="in" type="number" inputmode="numeric" data-part="${i}" data-ch="${c.id}" data-k="base" value="${p.base}"></div>
          <div class="fg"><label>+ per round</label><input class="in" type="number" inputmode="numeric" data-part="${i}" data-ch="${c.id}" data-k="inc" value="${p.inc}"></div>
          <div class="fg"><label>Max</label><input class="in" type="number" inputmode="numeric" data-part="${i}" data-ch="${c.id}" data-k="cap" value="${p.cap || 0}"></div></div>`).join('')}
        <p class="hint">Day 1 legs → day 2 push → day 3 pull, then repeat. Each time an exercise comes around, its target goes up by "+ per round". Do the reps in sets across the day.</p>` : ''}
      ${c.enabled && c.start ? `<div class="sw-d">Started ${fmtShort(c.start)}</div>` : ''}</div>
      <button class="switch ${c.enabled ? 'on' : ''}" data-chal="${c.id}"></button></div>`).join('');

  const edges = (s.customEdges || []).map((e, i) => `<div class="ed-item" style="grid-template-columns:1fr auto auto" data-i="${i}"><span style="font-size:14px">${esc(e.text)}</span><span class="stag">${e.level.toUpperCase()}</span><button class="mini-btn" data-act="edge-del">${ICON.trash}</button></div>`).join('');

  const lb = s.lastBackup;
  const html = `
  <header class="top"><div class="brand">SYSTEM</div><span class="date-chip">DATA v${SCHEMA}</span></header>
  ${sec('identity', 'person', 'IDENTITY', identity)}
  ${sec('focus', 'target', 'FOCUS + QUEUE', focusB)}
  ${sec('habits', 'list', 'HABITS', `${habits}<button class="btn wide mt" data-act="new-habit">${ICON.plus}NEW HABIT</button>`)}
  ${sec('milestones', 'flag', 'MILESTONES', `${ms}<button class="btn wide mt" data-act="new-ms">${ICON.plus}NEW MILESTONE</button>`)}
  ${sec('challenges', 'lift', 'CHALLENGES', `${chal}<p class="hint">Ramp challenges grow with the day of the season. Extra reps bank toward your pace, so a big day covers a rest day. If it starts to hurt, scale down. Consistency beats volume.</p>`)}
  ${sec('edge', 'bolt', 'DAILY EDGE', `
    ${sw('edgeOn', 'Show a daily EDGE challenge', 'A small push outside your normal day. +0.25% when done.', s.edgeOn)}
    <div class="sw"><div class="sw-t">Default level</div><div class="seg"><button class="${s.edgeLevel === 'slight' ? 'on' : ''}" data-act="edge-lvl" data-l="slight">SLIGHT</button><button class="${s.edgeLevel === 'bold' ? 'on' : ''}" data-act="edge-lvl" data-l="bold">BOLD</button></div></div>
    <div class="sub-l" style="margin-top:14px">YOUR OWN EDGES (MIXED INTO THE DAILY PICK)</div>
    <div class="ed-list">${edges}</div>
    <div class="ed-item mt" style="grid-template-columns:1fr auto auto"><input class="in" id="edge-new" placeholder="e.g. Ask someone to go climbing"><select class="in" id="edge-lv" style="width:96px"><option value="slight">Slight</option><option value="bold">Bold</option></select><button class="mini-btn" data-act="edge-add">${ICON.plus}</button></div>`)}
  ${sec('baseline', 'target', 'STARTING POINT', `
    <p class="hint" style="margin-top:0">Where you were before VECTOR. Paths start here, and THE TALLY counts time saved against it. Be honest; it makes the wins real.</p>
    <div class="g3"><div class="fg"><label>Got up at</label><input class="in" type="time" data-base="wake" value="${esc(s.baseline?.wake || '')}"></div>
    <div class="fg"><label>Fell asleep</label><input class="in" type="time" data-base="bed" value="${esc(s.baseline?.bed || '')}"></div>
    <div class="fg"><label>Screen h/day</label><input class="in" type="number" step="0.5" inputmode="decimal" data-base="screen" value="${s.baseline?.screen ? s.baseline.screen / 60 : ''}"></div></div>
    <div class="fg mt"><label>Bedtime goal (in bed by)</label><input class="in" type="time" id="bed-goal" value="${esc(s.bedGoal || '23:00')}"></div>
    <p class="hint">Each night's in-bed time steps toward this. It's always the strictest of: your sleep math, your 14-day bedtime path, and 15 minutes earlier than last night.</p>`)}
  ${sec('season', 'clock', 'SEASON', `
    <div class="fg"><label>Season start (Day 1)</label><input class="in" type="date" id="season-start" value="${s.seasonStart}"></div>
    <p class="hint">Before this date the app runs in warm-up mode. All pace math, the 1% meter and day-count challenges restart at Day 1 on this date. Nothing is deleted. Next year, set this to the new Jan 1 for a fresh season.</p>
    <div class="fg mt"><label>Check-in switches to night at</label><select class="in" id="morning-ends">${[11, 12, 13, 14, 15, 16, 17, 18].map((h) => `<option value="${h}" ${s.morningEnds === h ? 'selected' : ''}>${h > 12 ? h - 12 : h}:00 ${h >= 12 ? 'PM' : 'AM'}</option>`).join('')}</select></div>`)}
  ${sec('display', 'sun', 'DISPLAY + SOUND', `
    ${sw('sound', 'Sound effects', 'Soft clicks and chimes', s.sound)}
    <div class="fg"><label>Colors</label><select class="in" id="theme">${[['auto', 'Auto: white by day, black after 9 PM'], ['light', 'Always white'], ['dark', 'Always black']].map(([v, l]) => `<option value="${v}" ${(s.theme || 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${sw('big', 'Bigger text', 'Makes everything easier to read', !!s.bigText)}
    ${sw('calm', 'Calm motion', 'Turns animations way down', s.motion === 'calm')}
    ${sw('hidePrivate', 'Hide private names', 'Private habits show their nickname. The eye button on Home reveals them for a moment.', s.hidePrivate)}
    <div class="fg mt"><label>App name</label><input class="in" id="app-name" value="${esc(s.appName)}" maxlength="14"></div>`)}
  ${sec('wall', 'pulse', 'COMPUTER WALLPAPER', wallB())}
  ${sec('backup', 'save', 'BACKUP + RESTORE', `
    <p class="hint" style="margin-top:0">Your data lives only on this phone. Save a backup file every week (you'll get a reminder). Keep it in iCloud Drive or Files.</p>
    <div class="sw"><div><div class="sw-t">Last backup</div><div class="sw-d">${lb ? `${fmtShort(lb)} · ${diffDays(lb, today())} days ago` : 'Never'}</div></div></div>
    <div class="g2 mt"><button class="btn pri" data-act="export">${ICON.download}SAVE</button><button class="btn" data-act="import">${ICON.upload}RESTORE</button></div>
    <input type="file" id="import-file" accept="application/json,.json" hidden>`)}
  ${sec('science', 'book', 'THE SCIENCE', `<div class="playbook">${PLAYBOOK.map((p) => `<h4>${esc(p.t)}</h4><p>${esc(p.b)}</p>`).join('')}</div>`)}
  ${sec('danger', 'warn', 'RESET', `<p class="hint" style="margin-top:0">Erases every habit, day and review on this phone and starts fresh. Save a backup first.</p><button class="btn danger wide mt" data-act="erase">${ICON.trash}ERASE EVERYTHING</button>`)}
  <p class="hint center mt">Data format v${SCHEMA} · stored on this device · works offline</p>`;

  return { html, mount: (root) => mount(root, ctx) };
}

function mount(root, ctx) {
  const s = S.settings;
  const save = (k) => saveMeta(k);
  root.addEventListener('toggle', (e) => {
    const d = e.target.closest('details[data-sec]');
    if (d && d.open) { openSec = d.dataset.sec; root.querySelectorAll('details[data-sec]').forEach((x) => { if (x !== d) x.open = false; }); sfx.nav(); }
  }, true);

  let idTimer;
  root.addEventListener('input', (e) => {
    if (e.target.matches('[data-idt]')) {
      const row = e.target.closest('[data-id]');
      const x = S.identity.find((i) => i.id === row.dataset.id); x.text = e.target.value;
      clearTimeout(idTimer); idTimer = setTimeout(() => save('identity'), 400);
    }
  });

  root.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.dataset.base) {
      const k = el.dataset.base; s.baseline = s.baseline || {};
      s.baseline[k] = k === 'screen' ? Math.round(Number(el.value) * 60) : el.value;
      // a path that hasn't started yet picks up the new starting point
      const h = S.habits.find((x) => x.id === (k === 'screen' ? 'screen' : k === 'wake' ? 'wake' : null));
      if (h?.ramp && !h.ramp.start) h.ramp.from = s.baseline[k];
      await save('settings'); await save('habits'); toast('Starting point saved'); return;
    }
    if (el.dataset.ch) {
      const c = S.challenges.find((x) => x.id === el.dataset.ch);
      const tgt = el.dataset.part != null ? c.parts[Number(el.dataset.part)] : c;
      tgt[el.dataset.k] = el.dataset.k === 'name' ? el.value : Number(el.value); await save('challenges'); toast('Challenge updated'); return;
    }
    if (el.id === 'season-start' && el.value) {
      if (!confirm(`Set season Day 1 to ${el.value}? Pace and challenges restart from that day.`)) { el.value = s.seasonStart; return; }
      s.seasonStart = el.value; if (s.warmupStart > el.value) s.warmupStart = el.value;
      await save('settings'); toast('Season updated'); ctx.refresh();
    }
    if (el.id === 'bed-goal' && el.value) { s.bedGoal = el.value; await save('settings'); toast('Saved'); return; }
    if (el.id === 'theme') { s.theme = el.value; await save('settings'); const { applyTheme } = await import('../app.js'); applyTheme(); return; }
    if (el.id === 'morning-ends') { s.morningEnds = Number(el.value); await save('settings'); toast('Saved'); }
    if (el.id === 'app-name') { s.appName = el.value.trim() || 'VECTOR'; await save('settings'); toast('Renamed'); }
    if (el.id === 'import-file' && el.files[0]) { await ctx.importData(el.files[0]); el.value = ''; }
  });

  root.addEventListener('click', async (e) => {
    const set = e.target.closest('[data-set]');
    if (set) {
      const k = set.dataset.set;
      if (k === 'big') { s.bigText = !s.bigText; document.documentElement.classList.toggle('big', s.bigText); }
      else if (k === 'calm') { s.motion = s.motion === 'calm' ? 'full' : 'calm'; document.documentElement.classList.toggle('calm', s.motion === 'calm'); }
      else s[k] = !s[k];
      await save('settings'); sfx.tap(); set.classList.toggle('on'); return;
    }
    const chs = e.target.closest('[data-chal]');
    if (chs) {
      const c = S.challenges.find((x) => x.id === chs.dataset.chal);
      c.enabled = !c.enabled;
      if (c.enabled) c.start = today();
      await save('challenges'); sfx.check(); ctx.go('settings', {}, true); return;
    }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act;
    const qi = b.closest('.q-item');
    switch (a) {
      case 'id-add': S.identity.push({ id: uid(), text: '' }); await save('identity'); ctx.go('settings', {}, true); setTimeout(() => [...document.querySelectorAll('[data-idt]')].pop()?.focus(), 50); break;
      case 'id-del': { const id = b.closest('[data-id]').dataset.id; S.identity = S.identity.filter((x) => x.id !== id); await save('identity'); ctx.go('settings', {}, true); break; }
      case 'q-sort': s.queue.sort((a, b) => L.byImpact(S.habits.find((x) => x.id === a) || {}, S.habits.find((x) => x.id === b) || {})); await save('settings'); sfx.check(); toast('Queue sorted: most impact first'); ctx.go('settings', {}, true); break;
      case 'q-up': case 'q-down': {
        const q = s.queue, i = q.indexOf(qi.dataset.id), j = a === 'q-up' ? i - 1 : i + 1;
        if (j < 0 || j >= q.length) return;
        [q[i], q[j]] = [q[j], q[i]]; await save('settings'); sfx.tap(); ctx.go('settings', {}, true); break;
      }
      case 'q-start': {
        const h = S.habits.find((x) => x.id === qi.dataset.id);
        if (!confirm(`Start "${L.nameOf(h)}" as your focus habit now? The current focus stays tracked.`)) return;
        L.setFocus(h.id); L.autoStartRamps(today()); await save('habits'); await save('settings'); sfx.check(); ctx.go('settings', {}, true); break;
      }
      case 'edit-habit': sfx.tap(); ctx.editHabit(b.dataset.id); break;
      case 'new-habit': sfx.tap(); ctx.editHabit(null); break;
      case 'edit-ms': sfx.tap(); ctx.editMilestone(b.dataset.id); break;
      case 'new-ms': sfx.tap(); ctx.editMilestone(null); break;
      case 'edge-lvl': s.edgeLevel = b.dataset.l; await save('settings'); sfx.tap(); ctx.go('settings', {}, true); break;
      case 'edge-add': {
        const text = $('#edge-new', root).value.trim(); if (!text) return;
        s.customEdges = [...(s.customEdges || []), { text, level: $('#edge-lv', root).value }];
        await save('settings'); sfx.check(); ctx.go('settings', {}, true); break;
      }
      case 'edge-del': { const i = Number(b.closest('[data-i]').dataset.i); s.customEdges.splice(i, 1); await save('settings'); ctx.go('settings', {}, true); break; }
      case 'export': ctx.exportData(); break;
      case 'wall-on': {
        const k = root.querySelector('#wall-key').value;
        if (!k.trim()) { toast('Paste your GitHub key first'); break; }
        b.disabled = true; b.textContent = 'CONNECTING…';
        try { await Sync.connect(k); sfx.complete(); toast('Connected. Now copy your wallpaper link.'); openSec = 'wall'; ctx.go('settings', {}, true); }
        catch (err) { toast(err.message); b.disabled = false; b.textContent = 'CONNECT'; }
        break;
      }
      case 'wall-send': { b.textContent = 'SENDING…'; const ok = await Sync.push(); toast(ok ? 'Sent' : 'Could not send. Check your internet.'); openSec = 'wall'; ctx.go('settings', {}, true); break; }
      case 'wall-copy': try { await navigator.clipboard.writeText(Sync.wallLink()); toast('Link copied'); } catch (err) { toast('Press and hold the link to copy it'); } break;
      case 'wall-share': if (navigator.share) navigator.share({ title: 'VECTOR wallpaper', url: Sync.wallLink() }).catch(() => {}); else { try { await navigator.clipboard.writeText(Sync.wallLink()); toast('Link copied'); } catch (err) { /* ok */ } } break;
      case 'wall-off': if (confirm('Turn off wallpaper sync? The wallpaper will stop updating.')) { await Sync.disconnect(); openSec = 'wall'; ctx.go('settings', {}, true); } break;
      case 'import': $('#import-file', root).click(); break;
      case 'erase': {
        const typed = prompt('This deletes everything on this phone. Type ERASE to confirm.');
        if (typed !== 'ERASE') return;
        await eraseAll();
        location.reload();
        break;
      }
    }
  });
}
