/**
 * PSbooth - Web Audio Sound Effects (100% Offline, Tanpa File MP3 Eksternal)
 * Memberikan bunyi countdown "tit.. tit.. tit.." dan suara jepretan kamera studio yang renyah di iPad.
 */

let audioCtx = null;

function ensureAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudio() {
  ensureAudioContext();
}

export function playCountdownTick(isFinalBeat = false) {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(isFinalBeat ? 1046.5 : 659.25, now); // C6 atau E5

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, now + (isFinalBeat ? 0.16 : 0.095));

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.18);
}

export function playShutterSound() {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // White noise burst untuk suara mekanik kamera
  const bufferSize = Math.floor(ctx.sampleRate * 0.085);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1800, now);
  filter.Q.setValueAtTime(0.9, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.28, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);

  // Klik kedua shutter ("ka-chik!")
  const osc = ctx.createOscillator();
  const cGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(420, now + 0.035);
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);
  cGain.gain.setValueAtTime(0.18, now + 0.035);
  cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
  osc.connect(cGain);
  cGain.connect(ctx.destination);
  osc.start(now + 0.035);
  osc.stop(now + 0.09);
}

export function playSuccessChime() {
  const ctx = ensureAudioContext();
  if (!ctx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6 fanfare pasar malam!
  notes.forEach((freq, i) => {
    const t = ctx.currentTime + i * 0.075;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  });
}
