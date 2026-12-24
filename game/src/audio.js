// WebAudio synth: a gentle pentatonic harp loop over warm pads, plus every
// sound effect synthesized live. No audio files, starts on first gesture.
let ctx = null, master = null, musicTimer = 0, step = 0, rainNode = null;
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  } catch { ctx = null; }
}
function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(dur, vol, filterFreq, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, (dur * ctx.sampleRate) | 0);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterFreq; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start(t0);
}
export const sfx = {
  swing() { noise(0.16, 0.16, 2400); },
  hit() { noise(0.12, 0.3, 700); tone(160, 0.14, 'triangle', 0.25, 70); },
  hurt() { tone(300, 0.2, 'sawtooth', 0.12, 140); },
  coin() { tone(1320, 0.09, 'square', 0.06); tone(1760, 0.16, 'square', 0.06, null, 0.07); },
  chart() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.18, null, i * 0.11)); },
  quest() { [392, 523, 659].forEach((f, i) => tone(f, 0.4, 'triangle', 0.16, null, i * 0.09)); },
  eat() { noise(0.09, 0.2, 900); noise(0.09, 0.18, 700, 0.13); },
  splash() { noise(0.35, 0.14, 600); },
  neigh() { tone(620, 0.35, 'sawtooth', 0.05, 880); tone(880, 0.3, 'sawtooth', 0.04, 520, 0.3); },
  bell() { tone(659, 1.6, 'sine', 0.22); tone(1318, 1.1, 'sine', 0.07); tone(494, 1.8, 'sine', 0.14, null, 0.45); },
  fire() { noise(0.5, 0.2, 500); tone(220, 0.4, 'triangle', 0.1, 330); },
  wolf() { tone(440, 0.5, 'sawtooth', 0.05, 660); tone(660, 0.6, 'sawtooth', 0.045, 392, 0.45); },
  buy() { sfx.coin(); tone(784, 0.25, 'triangle', 0.14, null, 0.12); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.7, 'triangle', 0.2, null, i * 0.16)); },
  thunder() { noise(1.4, 0.22, 120); },
};
// Slow harp arpeggio in D major pentatonic; chord roots drift like weather.
const ROOTS = [146.83, 110, 98, 130.81]; // D3 A2 G2 C3
const SCALE = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2];
export function updateMusic(dt, raining) {
  if (!ctx) return;
  musicTimer -= dt;
  if (musicTimer <= 0) {
    musicTimer = 0.42;
    const bar = (step / 8) | 0, root = ROOTS[bar % ROOTS.length];
    if (step % 8 === 0) { tone(root, 3.6, 'sine', 0.10); tone(root * 1.5, 3.6, 'sine', 0.05); tone(root * 2, 3.4, 'triangle', 0.035); }
    const idx = [0, 2, 4, 5, 4, 2, 3, 1][step % 8];
    if (step % 2 === 0 || Math.random() < 0.4) tone(root * 2 * SCALE[idx], 1.1, 'triangle', 0.075);
    step++;
  }
  if (raining && !rainNode) {
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    rainNode = ctx.createBufferSource(); rainNode.buffer = buf; rainNode.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
    const g = ctx.createGain(); g.gain.value = 0.035;
    rainNode.connect(f); f.connect(g); g.connect(master); rainNode.start();
    rainNode._g = g;
  } else if (!raining && rainNode) {
    try { rainNode._g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8); rainNode.stop(ctx.currentTime + 0.9); } catch { /* already stopped */ }
    rainNode = null;
  }
}
