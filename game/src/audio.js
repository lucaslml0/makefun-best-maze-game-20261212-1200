// audio.js — every sound is synthesised with WebAudio; there are no audio files.
// The context is created lazily on the first user gesture (browser autoplay rules),
// and the whole module is a no-op until then, so headless renders stay silent.

let ctx = null;
let muted = false;
let waterNodes = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  startWater();
}

export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.08, freq = 800, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

// A soft looping wash of filtered noise: the flooded vault breathing.
function startWater() {
  if (!ctx || waterNodes) return;
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = muted ? 0 : 0.035;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 140;
  lfo.connect(lfoGain).connect(filter.frequency);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(); lfo.start();
  waterNodes = { g };
}

export const sfx = {
  step() { noise(0.07, { gain: 0.045, freq: 440 + Math.random() * 160 }); }, // wet stone, pitch varies
  bump() { tone(90, 0.09, { type: 'triangle', gain: 0.07 }); },
  key() { tone(880, 0.16, { gain: 0.1 }); tone(1318, 0.24, { gain: 0.1, delay: 0.09 }); tone(1760, 0.3, { gain: 0.06, delay: 0.18 }); },
  torch() { noise(0.35, { gain: 0.06, freq: 1800 }); tone(523, 0.2, { gain: 0.05, slide: 160 }); },
  gateLocked() { tone(140, 0.22, { type: 'square', gain: 0.045 }); tone(118, 0.26, { type: 'square', gain: 0.04, delay: 0.12 }); },
  gateOpen() { noise(0.9, { gain: 0.1, freq: 220 }); tone(65, 0.9, { type: 'triangle', gain: 0.14, slide: 40 }); tone(392, 0.5, { gain: 0.07, delay: 0.35 }); tone(587, 0.6, { gain: 0.07, delay: 0.5 }); },
  caught() { tone(660, 0.35, { type: 'sawtooth', gain: 0.06, slide: -420 }); noise(0.4, { gain: 0.09, freq: 900 }); },
  descend() { tone(392, 0.3, { gain: 0.09 }); tone(311, 0.3, { gain: 0.09, delay: 0.16 }); tone(233, 0.55, { gain: 0.1, delay: 0.32 }); },
  win() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.42, { gain: 0.1, delay: i * 0.15 })); },
  click() { tone(740, 0.06, { gain: 0.05 }); },
};
