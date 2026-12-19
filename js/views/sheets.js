// Pop-up sheets: habit detail + editor, milestone detail + editor.
import { S, saveMeta } from '../db.js';
import { today, addDays, esc, uid, fmtShort, fmtNum, diffDays } from '../util.js';
import * as L from '../logic.js';
import { sheet, paceBar, ICON, sc, toast, burst, celebrate, $, $$ } from '../ui.js';
import { sfx } from '../sound.js';

const TYPES = [
  ['check', 'Checkbox (done / not done)'], ['time', 'Time of day'], ['number', 'Number'], ['count', 'Small count (tap buttons)'],
  ['slider', 'Slider'], ['duration', 'Duration (hours + minutes)'], ['activity', 'Activity (type + minutes)'],
  ['checklist', 'Checklist'], ['text', 'Short text'], ['sleep', 'Sleep hours (auto from bedtime + wake)'],
];
const GOALS = {
  check: [['done', 'Done'], ['', 'No goal (just log)']],
  checklist: [['done', 'All items done'], ['', 'No goal (just log)']],
  text: [['done', 'Written something'], ['', 'No goal (just log)']],
  activity: [['>=', 'At least N minutes (1 = anything counts)'], ['', 'No goal (just log)']],
  time: [['between', 'Between two times'], ['<=', 'At or before'], ['>=', 'At or after'], ['', 'No goal (just log)']],
  num: [['>=', 'At least'], ['<=', 'At most'], ['between', 'Between'], ['', 'No goal (just log)']],
};
const goalsFor = (type) => GOALS[type] || GOALS.num;

// ================= HABIT EDITOR =================
export function editHabit(ctx, id) {
  const isNew = !id;
  const src = isNew
    ? { id: uid(), name: '', icon: '•', private: false, nick: '', slot: 'night', type: 'check', status: 'queued', target: { perWeek: 5 }, cue: '', tiny: '', created: today(), since: null }
    : structuredClone(S.habits.find((x) => x.id === id));
  let h = src;

  const form = () => {
    const goals = goalsFor(h.type);
    const t = h.target || {};
    const goalVal = !h.target ? '' : t.op || 'done';
    const isTime = h.type === 'time';
    const inType = isTime ? 'time' : 'number';
    const showVal = ['>=', '<=', 'between'].includes(goalVal);
    return `
    <h3>${isNew ? 'New habit' : 'Edit habit'}</h3>
    <div class="fg"><label>Name</label><input class="in" name="name" value="${esc(h.name)}" placeholder="e.g. Read 10 pages"></div>
    <div class="g2">
      <div class="fg"><label>Icon (1 symbol or emoji)</label><input class="in" name="icon" maxlength="3" value="${esc(h.icon)}"></div>
      <div class="fg"><label>Check-in</label><select class="in" name="slot"><option value="morning" ${h.slot === 'morning' ? 'selected' : ''}>Morning</option><option value="night" ${h.slot === 'night' ? 'selected' : ''}>Night</option></select></div>
    </div>
    <div class="sw"><div><div class="sw-t">Private</div><div class="sw-d">Shows a nickname instead of the real name</div></div><button class="switch ${h.private ? 'on' : ''}" data-sw="private"></button></div>
    ${h.private ? `<div class="fg mt"><label>Nickname shown instead</label><input class="in" name="nick" value="${esc(h.nick)}" placeholder="e.g. Project X"></div>` : ''}
    <div class="fg mt"><label>Type of input</label><select class="in" name="type" data-rerender>${TYPES.map(([v, l]) => `<option value="${v}" ${h.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${h.type === 'slider' || h.type === 'count' ? `<div class="g2"><div class="fg"><label>Min</label><input class="in" type="number" name="min" value="${h.min ?? (h.type === 'count' ? 0 : 1)}"></div><div class="fg"><label>Max</label><input class="in" type="number" name="max" value="${h.max ?? (h.type === 'count' ? 3 : 10)}"></div></div>` : ''}
    ${h.type === 'slider' ? `<div class="g2"><div class="fg"><label>Low label</label><input class="in" name="minLabel" value="${esc(h.minLabel || '')}"></div><div class="fg"><label>High label</label><input class="in" name="maxLabel" value="${esc(h.maxLabel || '')}"></div></div>` : ''}
    ${h.type === 'number' || h.type === 'count' ? `<div class="fg"><label>Unit</label><input class="in" name="unit" value="${esc(h.unit || '')}" placeholder="steps, pages, meals…"></div>` : ''}
    ${h.type === 'activity' ? `<div class="fg"><label>Activity types (comma separated)</label><input class="in" name="options" value="${esc((h.options || ['Gym', 'Walk', 'Run', 'Other']).join(', '))}"></div>` : ''}
    ${h.type === 'checklist' ? `<div class="fg"><label>Checklist items</label><div class="ed-list" id="items">${(h.items || []).map((it) => itemRow(it)).join('')}</div><button class="btn sm mt" data-act="add-item">${ICON.plus}ADD ITEM</button></div>` : ''}

    <div class="sub-l" style="margin-top:20px">TARGET</div>
    <div class="fg"><label>Goal</label><select class="in" name="goal" data-rerender>${goals.map(([v, l]) => `<option value="${v}" ${goalVal === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${showVal ? `<div class="${goalVal === 'between' ? 'g2' : ''}">
      <div class="fg"><label>${goalVal === 'between' ? 'From' : 'Value'}${h.type === 'duration' ? ' (minutes)' : h.type === 'sleep' ? ' (hours)' : h.type === 'activity' ? ' (minutes)' : ''}</label><input class="in" type="${inType}" step="any" name="value" value="${esc(t.value ?? '')}"></div>
      ${goalVal === 'between' ? `<div class="fg"><label>To</label><input class="in" type="${inType}" step="any" name="value2" value="${esc(t.value2 ?? '')}"></div>` : ''}</div>` : ''}
    ${goalVal !== '' ? `<div class="fg"><label>How many days a week</label><select class="in" name="perWeek">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${(t.perWeek ?? 7) === n ? 'selected' : ''}>${n} of 7</option>`).join('')}</select></div>
    <div class="g2"><div class="fg"><label>Impact</label><select class="in" name="impact">${[[5, '5 · Keystone'], [4, '4 · High'], [3, '3 · Medium'], [2, '2 · Low'], [1, '1 · Minor']].map(([v, l]) => `<option value="${v}" ${Number(h.impact ?? 3) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="fg"><label>Gradual path</label><select class="in" name="ramp"><option value="0" ${!h.ramp ? 'selected' : ''}>Off: full goal now</option>${[14, 30, 60, 90, 180, 365].map((d) => `<option value="${d}" ${h.ramp?.days === d ? 'selected' : ''}>${d < 365 ? `${d} days` : '1 year'}</option>`).join('')}</select></div></div>
    <p class="hint" style="margin-top:-6px">Higher impact counts more in your scores and ranks higher on Home. A gradual path builds from where you are now up to the goal. See it by tapping the habit.</p>` : ''}

    <div class="sub-l" style="margin-top:20px">MAKE IT STICK</div>
    <div class="fg"><label>When/then plan: "When ___, I will ___"</label><textarea class="in" name="cue" rows="2" placeholder="When I finish lunch, I will…">${esc(h.cue || '')}</textarea></div>
    <div class="fg"><label>Tiny version (for hard days)</label><input class="in" name="tiny" value="${esc(h.tiny || '')}" placeholder="The 2-minute version"></div>
    <div class="fg"><label>Status</label><select class="in" name="status">${[['active', 'Active: tracked now'], ['queued', 'Queued: waiting for focus'], ['built', 'Built: on autopilot, still tracked'], ['paused', 'Paused: hidden, history kept']].concat(h.status === 'focus' ? [['focus', 'Focus (current)']] : []).map(([v, l]) => `<option value="${v}" ${h.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <button class="btn pri wide" data-act="save">${ICON.check}SAVE</button>
    ${isNew ? '' : `<button class="btn danger wide mt" data-act="delete">${ICON.trash}DELETE HABIT</button>`}`;
  };
  const itemRow = (it) => `<div class="ed-item" data-item="${it.id}"><input class="in" value="${esc(it.text)}" placeholder="Item"><button class="mini-btn" data-act="item-up">${ICON.up}</button><button class="mini-btn" data-act="item-down">${ICON.down}</button><button class="mini-btn" data-act="item-del">${ICON.trash}</button></div>`;

  const collect = (root) => {
    const g = (n) => root.querySelector(`[name="${n}"]`);
    const val = (n) => g(n)?.value;
    h.name = val('name')?.trim() ?? h.name;
    h.icon = val('icon') ?? h.icon;
    h.slot = val('slot') ?? h.slot;
    if (g('nick')) h.nick = val('nick');
    const newType = val('type');
    const typeChanged = newType && newType !== h.type;
    h.type = newType || h.type;
    if (typeChanged && h.ramp) h.ramp = { ...h.ramp, start: null, from: null };
    for (const k of ['min', 'max']) if (g(k)) h[k] = Number(val(k));
    for (const k of ['minLabel', 'maxLabel', 'unit']) if (g(k)) h[k] = val(k);
    if (g('options')) h.options = val('options').split(',').map((s) => s.trim()).filter(Boolean);
    if (root.querySelector('#items')) h.items = $$('#items .ed-item', root).map((r) => ({ id: r.dataset.item, text: r.querySelector('input').value.trim() })).filter((x) => x.text);
    h.cue = val('cue') ?? h.cue; h.tiny = val('tiny') ?? h.tiny; h.status = val('status') ?? h.status;
    if (g('impact')) h.impact = Number(val('impact'));
    if (g('ramp')) {
      const d = Number(val('ramp'));
      h.ramp = d ? { from: null, start: null, ...(h.ramp || {}), days: d } : null;
    }
    let goal = val('goal');
    if (typeChanged) goal = goalsFor(h.type)[0][0];
    if (goal === '' || goal == null) h.target = null;
    else {
      const t = { perWeek: Number(val('perWeek') || h.target?.perWeek || 7) };
      if (goal !== 'done') {
        t.op = goal;
        const conv = (x) => (h.type === 'time' ? x : x === '' || x == null ? null : Number(x));
        t.value = conv(val('value') ?? (typeChanged ? '' : h.target?.value));
        if (goal === 'between') t.value2 = conv(val('value2') ?? h.target?.value2);
        if (t.value == null || t.value === '') t.value = h.type === 'time' ? '07:00' : h.type === 'activity' ? 1 : 0;
        if (goal === 'between' && (t.value2 == null || t.value2 === '')) t.value2 = h.type === 'time' ? '08:00' : t.value;
      }
      h.target = t;
    }
  };

  sheet(form(), {
    title: isNew ? 'NEW HABIT' : 'EDIT HABIT',
    onMount: (api) => {
      const root = api.el;
      root.onchange = (e) => { if (e.target.matches('[data-rerender]')) { collect(root); api.set(form()); } };
      root.onclick = async (e) => {
        const sw = e.target.closest('[data-sw]');
        if (sw) { collect(root); h[sw.dataset.sw] = !h[sw.dataset.sw]; sfx.tap(); api.set(form()); return; }
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act;
        const row = b.closest('.ed-item');
        if (a === 'add-item') { collect(root); h.items = [...(h.items || []), { id: uid(), text: '' }]; api.set(form()); $$('#items input', root).pop()?.focus(); }
        if (a === 'item-del') { row.remove(); }
        if (a === 'item-up' && row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
        if (a === 'item-down' && row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
        if (a === 'save') {
          collect(root);
          if (!h.name) { toast('Give it a name first'); return; }
          const old = S.habits.find((x) => x.id === h.id);
          const t = today();
          if (L.LIVE.includes(h.status) && (!old || !L.LIVE.includes(old.status) || !h.since)) h.since = t;
          if (h.status === 'queued' && !S.settings.queue.includes(h.id)) S.settings.queue.push(h.id);
          if (h.status !== 'queued') S.settings.queue = S.settings.queue.filter((q) => q !== h.id);
          if (old?.status === 'focus' && h.status !== 'focus') S.settings.focus = null;
          if (old) Object.assign(old, h); else S.habits.push(h);
          L.autoStartRamps(t);
          await saveMeta('habits'); await saveMeta('settings');
          sfx.check(); api.close(); toast('Saved'); ctx.refresh();
        }
        if (a === 'delete') {
          if (!confirm(`Delete "${h.name}"? Its past entries stay in your backup files but won't show anymore.`)) return;
          S.habits = S.habits.filter((x) => x.id !== h.id);
          S.settings.queue = S.settings.queue.filter((q) => q !== h.id);
          if (S.settings.focus?.habitId === h.id) S.settings.focus = null;
          await saveMeta('habits'); await saveMeta('settings');
          sfx.uncheck(); api.close(); ctx.refresh();
        }
      };
    },
  });
}

// ================= MILESTONE DETAIL =================
export function openMilestone(ctx, id) {
  const m = S.milestones.find((x) => x.id === id);
  if (!m) return;
  const build = () => {
    const p = L.msPace(m);
    const steps = m.kind === 'checklist' ? `
      <div class="sub-l">PROGRESSION · TAP TO COMPLETE</div>
      <div class="list-tg">${m.steps.map((s) => `<button class="${s.done ? 'on' : ''}" data-act="step" data-s="${s.id}"><span class="bx">${ICON.tick}</span><span style="flex:1">${esc(s.text)}</span>${s.done ? `<span class="lbl">${fmtShort(s.done)}</span>` : ''}</button>`).join('')}</div>
      <div class="ed-item mt" style="grid-template-columns:1fr auto"><input class="in" id="newstep" placeholder="Add a step…"><button class="btn sm" data-act="add-step">${ICON.plus}ADD</button></div>`
      : `<div class="sub-l">LOG PROGRESS</div>
      <div class="ed-item" style="grid-template-columns:1fr auto"><input class="in" type="number" step="any" inputmode="decimal" id="logval" placeholder="Current ${esc(m.unit || 'value')}"><button class="btn sm" data-act="log">${ICON.plus}LOG</button></div>
      ${(m.log || []).slice().reverse().slice(0, 12).map((l) => `<div class="between" style="padding:8px 0;border-bottom:1px solid var(--line)"><span class="mono lbl">${fmtShort(l.date)}</span><span class="mono">${fmtNum(l.value, 2)} ${esc(m.unit || '')}</span></div>`).join('')}`;
    return `
      <h3>${esc(m.icon || '')} ${esc(L.nameOf(m))}</h3>
      <div class="panel mt">
        <div class="between"><span class="lbl">${Math.round(p.pct * 100)}% DONE · ${Math.round(p.elapsed * 100)}% OF TIME USED</span><span class="st-tag ${sc(p.status)}-t">${p.label}</span></div>
        <div class="mt">${paceBar(p.pct, { marker: p.status === 'done' ? null : p.elapsed, status: p.status })}</div>
        <div class="ms-nums" style="display:flex;justify-content:space-between;font:10.5px var(--mono);color:var(--dim);margin-top:8px"><span>START ${fmtShort(m.start)}</span><span>DUE ${fmtShort(m.due)} · ${p.daysLeft >= 0 ? `${p.daysLeft}D LEFT` : 'PAST'}</span></div>
        <p class="hint">The ▼ marker is where you'd be if you moved at an even pace from start to due date. Fill past it = ahead.</p>
      </div>
      ${steps}
      <button class="btn wide mt" data-act="edit">EDIT MILESTONE</button>`;
  };
  sheet(build(), {
    title: 'MILESTONE',
    onMount: (api) => {
      api.el.onclick = async (e) => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act;
        if (a === 'edit') { api.close(); editMilestone(ctx, id); return; }
        if (a === 'step') {
          const s = m.steps.find((x) => x.id === b.dataset.s);
          s.done = s.done ? null : today();
          await saveMeta('milestones');
          if (s.done) { burst(b); sfx.check(); } else sfx.uncheck();
          if (L.msPace(m).status === 'done') { sfx.graduate(); await celebrate('MILESTONE COMPLETE', L.nameOf(m).toUpperCase()); }
          api.set(build()); ctx.refresh();
        }
        if (a === 'add-step') {
          const inp = $('#newstep', api.el); const text = inp.value.trim(); if (!text) return;
          m.steps.push({ id: uid(), text, done: null });
          await saveMeta('milestones'); sfx.tap(); api.set(build()); ctx.refresh();
          $('#newstep', api.el).focus();
        }
        if (a === 'log') {
          const v = parseFloat($('#logval', api.el).value); if (isNaN(v)) return;
          m.log = (m.log || []).filter((l) => l.date !== today());
          m.log.push({ date: today(), value: v });
          await saveMeta('milestones'); sfx.check();
          if (L.msPace(m).status === 'done') { sfx.graduate(); await celebrate('MILESTONE COMPLETE', L.nameOf(m).toUpperCase()); }
          api.set(build()); ctx.refresh();
        }
      };
    },
  });
}

// ================= MILESTONE EDITOR =================
export function editMilestone(ctx, id) {
  const isNew = !id;
  const t = today();
  let m = isNew
    ? { id: uid(), name: '', icon: '◇', private: false, nick: '', kind: 'checklist', start: t, due: addDays(t, 90), steps: [], startVal: 0, goal: 100, unit: '', log: [], created: t }
    : structuredClone(S.milestones.find((x) => x.id === id));

  const stepRow = (s) => `<div class="ed-item ${s.done ? 'done' : ''}" data-step="${s.id}" data-done="${s.done || ''}"><input class="in" value="${esc(s.text)}"><button class="mini-btn" data-act="s-up">${ICON.up}</button><button class="mini-btn" data-act="s-down">${ICON.down}</button><button class="mini-btn" data-act="s-del">${ICON.trash}</button></div>`;
  const form = () => `
    <h3>${isNew ? 'New milestone' : 'Edit milestone'}</h3>
    <div class="fg"><label>Name</label><input class="in" name="name" value="${esc(m.name)}" placeholder="e.g. Run a 5K"></div>
    <div class="g2"><div class="fg"><label>Icon</label><input class="in" name="icon" maxlength="3" value="${esc(m.icon)}"></div>
      <div class="fg"><label>Type</label><select class="in" name="kind" data-rerender><option value="checklist" ${m.kind === 'checklist' ? 'selected' : ''}>Checklist of steps</option><option value="number" ${m.kind === 'number' ? 'selected' : ''}>Number to reach</option></select></div></div>
    <div class="sw"><div><div class="sw-t">Private</div><div class="sw-d">Show a nickname instead</div></div><button class="switch ${m.private ? 'on' : ''}" data-sw="private"></button></div>
    ${m.private ? `<div class="fg mt"><label>Nickname</label><input class="in" name="nick" value="${esc(m.nick || '')}"></div>` : ''}
    <div class="g2 mt"><div class="fg"><label>Start date</label><input class="in" type="date" name="start" value="${m.start}"></div><div class="fg"><label>Target date</label><input class="in" type="date" name="due" value="${m.due}"></div></div>
    ${m.kind === 'number' ? `<div class="g3"><div class="fg"><label>Start value</label><input class="in" type="number" step="any" name="startVal" value="${m.startVal ?? 0}"></div><div class="fg"><label>Goal</label><input class="in" type="number" step="any" name="goal" value="${m.goal ?? 100}"></div><div class="fg"><label>Unit</label><input class="in" name="unit" value="${esc(m.unit || '')}"></div></div>`
      : `<div class="fg"><label>Steps (in order)</label><div class="ed-list" id="steps">${m.steps.map(stepRow).join('')}</div><button class="btn sm mt" data-act="s-add">${ICON.plus}ADD STEP</button></div>`}
    <button class="btn pri wide mt" data-act="save">${ICON.check}SAVE</button>
    ${isNew ? '' : `<button class="btn danger wide mt" data-act="delete">${ICON.trash}DELETE MILESTONE</button>`}`;

  const collect = (root) => {
    const v = (n) => root.querySelector(`[name="${n}"]`)?.value;
    m.name = v('name')?.trim() ?? m.name; m.icon = v('icon') ?? m.icon; m.kind = v('kind') ?? m.kind;
    if (v('nick') != null) m.nick = v('nick');
    m.start = v('start') || m.start; m.due = v('due') || m.due;
    if (v('goal') != null) { m.startVal = Number(v('startVal')); m.goal = Number(v('goal')); m.unit = v('unit'); }
    if (root.querySelector('#steps')) m.steps = $$('#steps .ed-item', root).map((r) => ({ id: r.dataset.step, text: r.querySelector('input').value.trim(), done: r.dataset.done || null })).filter((s) => s.text);
  };

  sheet(form(), {
    title: isNew ? 'NEW MILESTONE' : 'EDIT MILESTONE',
    onMount: (api) => {
      const root = api.el;
      root.onchange = (e) => { if (e.target.matches('[data-rerender]')) { collect(root); api.set(form()); } };
      root.onclick = async (e) => {
        const sw = e.target.closest('[data-sw]');
        if (sw) { collect(root); m[sw.dataset.sw] = !m[sw.dataset.sw]; sfx.tap(); api.set(form()); return; }
        const b = e.target.closest('[data-act]'); if (!b) return;
        const a = b.dataset.act, row = b.closest('.ed-item');
        if (a === 's-add') { collect(root); m.steps.push({ id: uid(), text: '', done: null }); api.set(form()); $$('#steps input', root).pop()?.focus(); }
        if (a === 's-del') row.remove();
        if (a === 's-up' && row.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
        if (a === 's-down' && row.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
        if (a === 'save') {
          collect(root);
          if (!m.name) { toast('Give it a name first'); return; }
          if (diffDays(m.start, m.due) < 1) { toast('Target date must be after the start date'); return; }
          const old = S.milestones.find((x) => x.id === m.id);
          if (old) Object.assign(old, m); else S.milestones.push(m);
          await saveMeta('milestones'); sfx.check(); api.close(); toast('Saved'); ctx.refresh();
        }
        if (a === 'delete') {
          if (!confirm(`Delete milestone "${m.name}"?`)) return;
          S.milestones = S.milestones.filter((x) => x.id !== m.id);
          await saveMeta('milestones'); api.close(); ctx.refresh();
        }
      };
    },
  });
}
