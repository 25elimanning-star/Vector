// Tiny synthesized sounds (no audio files needed). Mute in Settings.
import { S } from './db.js';

let ctx;
function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { dur = 0.12, type = 'sine', gain = 0.05, at = 0, to = null } = {}) {
  const c = ac();
  const t0 = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

const play = (fn) => { try { if (S.settings?.sound) fn(); } catch (e) { /* audio not ready */ } };

export const sfx = {
  tap: () => play(() => tone(1800, { dur: 0.035, type: 'square', gain: 0.012 })),
  nav: () => play(() => { tone(620, { dur: 0.07, type: 'triangle', gain: 0.03, to: 900 }); }),
  check: () => play(() => { tone(880, { dur: 0.09, type: 'triangle', gain: 0.05 }); tone(1320, { dur: 0.16, type: 'sine', gain: 0.045, at: 0.06 }); }),
  uncheck: () => play(() => tone(520, { dur: 0.1, type: 'triangle', gain: 0.035, to: 340 })),
  rep: () => play(() => tone(1040, { dur: 0.06, type: 'sine', gain: 0.04, to: 1400 })),
  complete: () => play(() => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, { dur: 0.28, type: 'triangle', gain: 0.045, at: i * 0.075 })); tone(2093, { dur: 0.6, gain: 0.02, at: 0.4 }); }),
  boot: () => play(() => { tone(180, { dur: 0.5, type: 'sawtooth', gain: 0.012, to: 720 }); tone(1440, { dur: 0.2, gain: 0.025, at: 0.42 }); }),
  graduate: () => play(() => { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, { dur: 0.4, type: 'sawtooth', gain: 0.02, at: i * 0.11 })); }),
};
export const unlockAudio = () => { try { ac(); } catch (e) { /* ignore */ } };
