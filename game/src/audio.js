// SPDX-License-Identifier: MIT
// Synthesised sounds only — no audio files. Every effect is a short WebAudio
// blip or filtered noise burst, built on the first user gesture (browsers
// keep the context suspended until then). Safe to call before any gesture:
// it simply does nothing until the context is running.

let context = null;
let master = null;

function ensure() {
  if (context) return context;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.25;
    master.connect(context.destination);
  } catch {
    return null;
  }
  return context;
}

export function unlockAudio() {
  const ctx = ensure();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(freq, duration, type, volume, slideTo) {
  const ctx = ensure();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function noise(duration, volume, cutoff) {
  const ctx = ensure();
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(now);
}

export const sfx = {
  click() { tone(660, 0.06, 'sine', 0.25); },
  plant() { tone(320, 0.09, 'sine', 0.35, 520); noise(0.05, 0.1, 1200); },
  water() { noise(0.28, 0.3, 2400); tone(520, 0.18, 'sine', 0.12, 380); },
  harvest() { tone(740, 0.08, 'triangle', 0.35); setTimeout(() => tone(990, 0.1, 'triangle', 0.3), 70); },
  coin() { tone(1180, 0.09, 'sine', 0.3); setTimeout(() => tone(1560, 0.14, 'sine', 0.28), 80); },
  day() { tone(523, 0.12, 'triangle', 0.25); setTimeout(() => tone(659, 0.12, 'triangle', 0.25), 110); setTimeout(() => tone(784, 0.18, 'triangle', 0.25), 220); },
  wither() { tone(220, 0.25, 'sawtooth', 0.15, 140); },
  error() { tone(180, 0.12, 'square', 0.12); },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.3), i * 130));
  },
};
