// audio.js — every sound is synthesized with WebAudio: card snaps,
// flame whooshes, wax seals, a low furnace drone under the duel.
// No audio files, no network. Starts on first user gesture; M mutes.

export function makeAudio() {
  return { ctx: null, muted: false, drone: null, master: null };
}

export function ensureAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio.ctx;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.5;
    audio.master.connect(audio.ctx.destination);
    startDrone(audio);
  } catch {
    audio.ctx = null;
  }
  return audio.ctx;
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.5;
}

function tone(audio, freq, dur, type, vol, slideTo, delay) {
  const ctx = audio.ctx;
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol || 0.18, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(audio, dur, vol, filterFreq, delay) {
  const ctx = audio.ctx;
  if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq || 900;
  filter.Q.value = 0.8;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol || 0.15, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(audio.master);
  src.start(t0);
}

// The furnace under the table: two detuned low sines through a slow
// breathing gain. Quiet enough to forget, present enough to miss.
function startDrone(audio) {
  const ctx = audio.ctx;
  const gain = ctx.createGain();
  gain.gain.value = 0.035;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.015;
  lfo.connect(lfoGain).connect(gain.gain);
  for (const freq of [55, 82.5, 110.3]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.connect(gain);
    osc.start();
  }
  gain.connect(audio.master);
  lfo.start();
  audio.drone = gain;
}

export function playSound(audio, kind) {
  if (!audio.ctx || audio.muted) return;
  switch (kind) {
    case 'deal':
      noise(audio, 0.09, 0.10, 2400);
      break;
    case 'play':
      noise(audio, 0.07, 0.14, 3000);
      tone(audio, 520, 0.10, 'triangle', 0.10, 760);
      break;
    case 'strike':
      noise(audio, 0.16, 0.22, 700);
      tone(audio, 180, 0.18, 'sawtooth', 0.12, 70);
      break;
    case 'guard':
      tone(audio, 330, 0.16, 'sine', 0.14, 440);
      tone(audio, 495, 0.20, 'sine', 0.08, 660, 0.05);
      break;
    case 'rite':
      tone(audio, 660, 0.22, 'sine', 0.10, 990);
      tone(audio, 880, 0.26, 'sine', 0.07, 1320, 0.07);
      break;
    case 'defy':
      tone(audio, 523, 0.14, 'triangle', 0.16);
      tone(audio, 659, 0.14, 'triangle', 0.16, null, 0.08);
      tone(audio, 784, 0.24, 'triangle', 0.18, null, 0.16);
      noise(audio, 0.25, 0.10, 1600, 0.02);
      break;
    case 'burn':
      noise(audio, 0.55, 0.26, 500);
      tone(audio, 220, 0.5, 'sawtooth', 0.08, 55);
      break;
    case 'seal':
      tone(audio, 196, 0.18, 'sine', 0.18, 147);
      noise(audio, 0.08, 0.08, 500, 0.02);
      break;
    case 'feed':
      noise(audio, 0.35, 0.18, 650);
      tone(audio, 392, 0.2, 'triangle', 0.10, 330, 0.05);
      break;
    case 'hurt':
      tone(audio, 140, 0.22, 'square', 0.10, 90);
      noise(audio, 0.14, 0.14, 900);
      break;
    case 'spectrum':
      for (let i = 0; i < 4; i++) {
        tone(audio, 440 * Math.pow(1.25, i), 0.2, 'triangle', 0.12, null, i * 0.07);
      }
      break;
    case 'win':
      for (let i = 0; i < 5; i++) {
        tone(audio, [523, 659, 784, 1046, 1318][i], 0.34, 'triangle', 0.16, null, i * 0.11);
      }
      break;
    case 'lose':
      for (let i = 0; i < 4; i++) {
        tone(audio, [392, 330, 262, 196][i], 0.42, 'sine', 0.16, null, i * 0.16);
      }
      break;
    case 'click':
      tone(audio, 700, 0.05, 'triangle', 0.07, 900);
      break;
    case 'error':
      tone(audio, 160, 0.14, 'square', 0.08, 130);
      break;
    case 'coin':
      tone(audio, 1180, 0.09, 'sine', 0.10);
      tone(audio, 1560, 0.16, 'sine', 0.10, null, 0.06);
      break;
    default:
      break;
  }
}
