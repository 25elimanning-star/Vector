// WALLPAPER SYNC — the phone keeps a private GitHub gist up to date so the
// computer wallpaper can show the same data. Free, no server of our own.
// The GitHub key stays on this phone only: it is never put in the gist.
import { S, saveMeta, onChange } from './db.js';
import { addDays, today } from './util.js';

const API = 'https://api.github.com/gists';
const FILE = 'vector.json';
const conf = () => S.settings.sync || {};
export const isOn = () => !!(conf().token && conf().gist);
export const wallLink = () => (conf().gist ? `${location.origin}${location.pathname.replace(/[^/]*$/, '')}wallpaper.html#${conf().gist}` : '');

/** only what the wallpaper needs: setup + the last 6 weeks of days. Never the key. */
export function snapshot() {
  const from = addDays(today(), -45);
  const { sync, ...settings } = S.settings;
  return JSON.stringify({
    app: 'vector-tracker', kind: 'wallpaper', sentAt: new Date().toISOString(),
    settings, identity: S.identity, habits: S.habits, milestones: S.milestones, challenges: S.challenges,
    days: Object.values(S.days).filter((d) => d.date >= from),
  });
}

const hdr = (token) => ({ Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' });

/** first time: check the key works and make the private gist */
export async function connect(token) {
  token = token.trim();
  const r = await fetch(API, { method: 'POST', headers: hdr(token), body: JSON.stringify({ description: 'VECTOR wallpaper data', public: false, files: { [FILE]: { content: snapshot() } } }) });
  if (r.status === 401) throw new Error('GitHub said that key is wrong. Copy it again.');
  if (r.status === 403 || r.status === 404) throw new Error('That key can\'t make gists. Make a new one and tick "gist".');
  if (!r.ok) throw new Error(`GitHub error ${r.status}. Try again in a minute.`);
  const g = await r.json();
  S.settings.sync = { token, gist: g.id, last: new Date().toISOString() };
  await saveMeta('settings');
  return g.id;
}

export async function disconnect() { delete S.settings.sync; await saveMeta('settings'); }

let busy = false, again = false;
export async function push() {
  if (!isOn()) return false;
  if (busy) { again = true; return false; }
  busy = true;
  try {
    const { token, gist } = conf();
    const r = await fetch(`${API}/${gist}`, { method: 'PATCH', headers: hdr(token), keepalive: true, body: JSON.stringify({ files: { [FILE]: { content: snapshot() } } }) });
    if (r.ok) { S.settings.sync.last = new Date().toISOString(); S.settings.sync.err = null; }
    else S.settings.sync.err = r.status === 401 ? 'Key expired or removed. Connect again.' : `Error ${r.status}`;
    return r.ok;
  } catch (e) { return false; /* offline: next change or next open sends it */ }
  finally { busy = false; if (again) { again = false; setTimeout(push, 3000); } }
}

let timer = null;
/** send a few seconds after you stop tapping, and whenever the app goes to the background */
export function start() {
  onChange(() => { if (!isOn()) return; clearTimeout(timer); timer = setTimeout(push, 8000); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) { clearTimeout(timer); timer = null; push(); } });
  if (isOn()) setTimeout(push, 4000); // catch up anything from last time
}
