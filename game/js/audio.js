// Emberlight — sound: every noise is synthesized with WebAudio, no audio files.
// One job: small procedural bleeps, crackles and chimes, muteable with M.

let ctx = null;
let muted = false;
let fireTimer = null;

export function setMuted(m) {
  muted = m;
  if (ctx && m) ctx.suspend();
  else if (ctx && !m) ctx.resume();
}

export function ensureAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended' && !muted) ctx.resume();
  return ctx;
}

function blip(freq, dur, type = 'sine', vol = 0.12, slide = 0) {
  const ac = ensureAudio();
  if (!ac || muted) return;
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide !== 0) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol = 0.08, lowpass = 1200) {
  const ac = ensureAudio();
  if (!ac || muted) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lowpass;
  const g = ac.createGain();
  g.gain.value = vol;
  src.connect(f);
  f.connect(g);
  g.connect(ac.destination);
  src.start();
}

/** Named sounds used by the game modules. */
export function sfx(name) {
  if (muted) return;
  switch (name) {
    case 'chop': noiseBurst(0.09, 0.14, 900); blip(140, 0.08, 'triangle', 0.1, -60); break;
    case 'pickup': blip(660, 0.09, 'sine', 0.11); setTimeout(() => blip(990, 0.12, 'sine', 0.09), 70); break;
    case 'eat': blip(420, 0.1, 'sine', 0.1, 120); break;
    case 'heal': blip(520, 0.16, 'sine', 0.1, 220); break;
    case 'craft': blip(330, 0.08, 'square', 0.05); setTimeout(() => blip(495, 0.1, 'square', 0.05), 90); break;
    case 'build': noiseBurst(0.16, 0.12, 700); setTimeout(() => blip(220, 0.14, 'triangle', 0.1, 60), 80); break;
    case 'swing': noiseBurst(0.12, 0.07, 2400); break;
    case 'hit': blip(190, 0.1, 'sawtooth', 0.09, -90); noiseBurst(0.08, 0.1, 1500); break;
    case 'hurt': blip(110, 0.28, 'sawtooth', 0.13, -50); break;
    case 'wispDie': blip(880, 0.22, 'sine', 0.09, -640); break;
    case 'beacon': blip(262, 0.5, 'sine', 0.12); setTimeout(() => blip(392, 0.5, 'sine', 0.12), 180); setTimeout(() => blip(523, 0.7, 'sine', 0.12), 360); break;
    case 'dawn': blip(392, 0.4, 'sine', 0.1); setTimeout(() => blip(587, 0.5, 'sine', 0.09), 200); break;
    case 'dusk': blip(330, 0.5, 'sine', 0.09, -110); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.5, 'sine', 0.11), i * 170)); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, 0.5, 'sine', 0.1), i * 200)); break;
    case 'click': blip(700, 0.05, 'sine', 0.06); break;
    default: break;
  }
}

/** A soft fire crackle while a campfire is on screen — started once, cheap. */
export function startFireLoop() {
  if (fireTimer !== null) return;
  fireTimer = setInterval(() => {
    if (!muted && Math.random() < 0.5) noiseBurst(0.05, 0.025, 1800);
  }, 420);
}
