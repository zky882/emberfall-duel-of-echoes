// audio.js — live WebAudio synthesis for card slides, strikes, execute, prophecy, and win/loss cues.

let audioContext = null;
let soundMuted = false;

let gestureUnlocked = false;

function ensureContext() {
  // Autoplay policy: never create/resume before the first real gesture,
  // and never let audio throw into game code.
  if (!gestureUnlocked) return null;
  try {
    if (!audioContext) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      audioContext = new AudioCtor();
    }
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    return audioContext;
  } catch { return null; }
}

export function unlockAudio() {
  gestureUnlocked = true;
  ensureContext();
}

export function setMuted(value) {
  soundMuted = value;
  return soundMuted;
}

export function isMuted() {
  return soundMuted;
}

function tone({ freq, end = null, type = 'sine', at = 0, length = 0.18, gain = 0.16 }) {
  const ctx = ensureContext();
  if (!ctx || soundMuted) return;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(30, end), start + length);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

function noise({ at = 0, length = 0.14, gain = 0.1, from = 2400, to = 500 }) {
  const ctx = ensureContext();
  if (!ctx || soundMuted) return;
  const start = ctx.currentTime + at;
  const frames = Math.max(1, Math.floor(ctx.sampleRate * length));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(start);
}

const ELEMENT_PITCH = { flame: 587, wave: 440, leaf: 523, stone: 349 };

export const sfx = {
  draw() { noise({ length: 0.09, gain: 0.05, from: 3200, to: 1400 }); },
  hover() { noise({ length: 0.05, gain: 0.022, from: 3600, to: 2200 }); },
  echoBell(element) {
    const base = ELEMENT_PITCH[element] ?? 523;
    tone({ freq: base, type: 'triangle', length: 0.55, gain: 0.1 });
    tone({ freq: base * 2.76, length: 0.34, gain: 0.035 });
    tone({ freq: base * 5.4, length: 0.16, gain: 0.015 });
  },
  heavyThud() {
    tone({ freq: 92, end: 38, type: 'sine', length: 0.34, gain: 0.22 });
    noise({ length: 0.16, gain: 0.13, from: 520, to: 120 });
  },
  stamp() {
    noise({ length: 0.07, gain: 0.2, from: 1500, to: 300 });
    tone({ freq: 150, end: 64, type: 'triangle', length: 0.18, gain: 0.18 });
  },
  select() { tone({ freq: 740, type: 'triangle', length: 0.07, gain: 0.06 }); },
  bankToggle() { tone({ freq: 620, end: 490, type: 'triangle', length: 0.08, gain: 0.06 }); },
  play() {
    noise({ length: 0.13, gain: 0.11, from: 1800, to: 420 });
    tone({ freq: 196, end: 98, type: 'triangle', length: 0.2, gain: 0.14 });
  },
  spell(element) {
    const base = ELEMENT_PITCH[element] ?? 523;
    tone({ freq: base, end: base * 2, type: 'sine', length: 0.32, gain: 0.12 });
    tone({ freq: base * 1.5, at: 0.07, length: 0.3, gain: 0.08 });
    noise({ length: 0.25, gain: 0.04, from: 4200, to: 900 });
  },
  strike() {
    noise({ length: 0.1, gain: 0.16, from: 900, to: 220 });
    tone({ freq: 140, end: 62, type: 'square', length: 0.14, gain: 0.07 });
  },
  heroHit() {
    tone({ freq: 110, end: 48, type: 'sawtooth', length: 0.3, gain: 0.13 });
    noise({ length: 0.2, gain: 0.12, from: 700, to: 160 });
  },
  death(element) {
    const base = ELEMENT_PITCH[element] ?? 440;
    noise({ length: 0.3, gain: 0.09, from: 1200, to: 240 });
    tone({ freq: base, at: 0.05, length: 0.42, gain: 0.1 });
    tone({ freq: base * 2, at: 0.12, length: 0.4, gain: 0.06 });
  },
  execute(element) {
    // Gavel strike + double echo chime.
    noise({ length: 0.12, gain: 0.16, from: 1100, to: 260 });
    tone({ freq: 165, end: 82, type: 'triangle', length: 0.22, gain: 0.14 });
    const base = ELEMENT_PITCH[element] ?? 523;
    tone({ freq: base, at: 0.08, type: 'triangle', length: 0.3, gain: 0.1 });
    tone({ freq: base * 1.5, at: 0.16, type: 'triangle', length: 0.32, gain: 0.09 });
  },
  prophecyBroken() {
    noise({ length: 0.2, gain: 0.12, from: 3800, to: 800 });
    tone({ freq: 659, end: 494, type: 'sawtooth', length: 0.18, gain: 0.08 });
    tone({ freq: 880, at: 0.1, type: 'triangle', length: 0.35, gain: 0.1 });
  },
  chain(count) {
    for (let i = 0; i < Math.min(count, 4); i++) {
      tone({ freq: 784 * Math.pow(1.26, i), at: i * 0.07, type: 'triangle', length: 0.24, gain: 0.09 });
    }
  },
  echo() { tone({ freq: 1046, length: 0.22, gain: 0.07 }); tone({ freq: 1568, at: 0.06, length: 0.24, gain: 0.05 }); },
  mend() { tone({ freq: 523, length: 0.25, gain: 0.08 }); tone({ freq: 784, at: 0.09, length: 0.3, gain: 0.08 }); },
  turn() { tone({ freq: 392, type: 'triangle', length: 0.12, gain: 0.07 }); tone({ freq: 587, at: 0.08, type: 'triangle', length: 0.16, gain: 0.07 }); },
  denied() { tone({ freq: 180, end: 140, type: 'square', length: 0.12, gain: 0.05 }); },
  win() {
    [523, 659, 784, 1046, 1318].forEach((freq, i) =>
      tone({ freq, at: i * 0.13, type: 'triangle', length: 0.5, gain: 0.13 }));
    noise({ at: 0.5, length: 0.6, gain: 0.04, from: 5000, to: 1600 });
  },
  loss() {
    [392, 330, 262, 196].forEach((freq, i) =>
      tone({ freq, at: i * 0.2, type: 'triangle', length: 0.55, gain: 0.12 }));
  },
};
