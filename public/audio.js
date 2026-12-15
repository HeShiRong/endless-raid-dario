let ctx,
  mix,
  enabled = false,
  interval,
  beat = 0;
function note(freq, length, level = 0.08, wave = 'square', delay = 0, last = freq) {
  if (!enabled || !ctx || document.hidden) return;
  const node = ctx.createOscillator(),
    gain = ctx.createGain();
  const at = ctx.currentTime + delay;
  node.type = wave;
  node.frequency.setValueAtTime(freq, at);
  node.frequency.exponentialRampToValueAtTime(last, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.009);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  node.connect(gain).connect(mix);
  node.start(at);
  node.stop(at + length + 0.01);
}
const roots = [73.42, 73.42, 58.27, 65.41, 73.42, 87.31, 65.41, 55];
function music() {
  const n = beat++ % 64;
  const f = roots[Math.floor(n / 8)];
  const notes = [2, 3, 4, 4.76, 3, 4, 6, 4];
  if (!(n % 2)) note(f, 0.36, 0.16, 'triangle');
  if (!(n % 4)) note(f * 1.5, 0.54, 0.06, 'triangle');
  note(notes[n % 8] * f, 0.27, 0.022, 'square');
  if (n % 8 === 0) note(126, 0.17, 0.12, 'sine', 0, 29);
}
export async function toggle() {
  if (!ctx) {
    ctx = new AudioContext();
    mix = ctx.createGain();
    mix.gain.value = 0.43;
    mix.connect(ctx.destination);
  }
  enabled = !enabled;
  if (enabled) {
    await ctx.resume();
    music();
    interval = setInterval(music, 188);
  } else {
    clearInterval(interval);
    await ctx.suspend();
  }
  return enabled;
}
export function cue(type) {
  if (!enabled) return;
  if (['sweep', 'nova', 'meteor'].includes(type)) {
    note(84, 0.58, 0.06, 'triangle', 0, 350);
    note(type === 'meteor' ? 240 : 138, 0.72, 0.12, 'sawtooth', 0.61, 38);
    if (type === 'meteor') note(201, 0.51, 0.08, 'square', 0.82, 52);
  }
  if (type === 'rise') note(75, 1.15, 0.12, 'sawtooth', 0, 297);
  if (type === 'victory')
    [330, 415, 494, 659, 830, 988, 1318].forEach((f, i) => note(f, 0.62, 0.08, 'square', i * 0.14));
  if (type === 'attack') note(460, 0.12, 0.033, 'triangle', 0, 75);
  if (type === 'drain' || type === 'smash' || type === 'death') note(144, 0.61, 0.09, 'sawtooth', 0.38, 36);
  if (type === 'join' || type === 'revive' || type === 'heal')
    [392, 523, 784].forEach((f, i) => note(f, 0.3, 0.048, 'square', i * 0.1));
  if (type === 'heroSkill') {
    [392, 587, 783].forEach((f, i) => note(f, 0.23, 0.05, 'triangle', 0.08 * i));
    note(730, 0.42, 0.08, 'square', 0.46, 120);
  }
  if (type === 'critical') {
    [294, 440, 587, 880, 1175, 880].forEach((f, i) => note(f, 0.45, 0.06, 'square', i * 0.12));
    note(216, 0.76, 0.16, 'sawtooth', 0.76, 30);
  }
}
