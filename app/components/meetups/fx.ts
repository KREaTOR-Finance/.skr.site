"use client";
// Small feel cues for meetups on the web: a vibration where the browser allows it, and short tones made with
// WebAudio (no files, nothing downloaded). Quiet by default and only after a tap.
let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}
export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // not supported
  }
}
function tone(freq: number, dur: number, gain: number, type: OscillatorType = "sine", glide?: number) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, a.currentTime + dur);
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start();
  o.stop(a.currentTime + dur);
}
/** The ink moment: a heavy thud and a paper slap. */
export function stampThud() {
  buzz([18, 30, 70]);
  tone(120, 0.32, 0.5, "sine", 45);
  const a = audio();
  if (!a) return;
  const len = Math.floor(a.sampleRate * 0.12);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = a.createBufferSource();
  const g = a.createGain();
  g.gain.value = 0.18;
  src.buffer = buf;
  src.connect(g).connect(a.destination);
  src.start();
}
export function tick() {
  buzz(8);
  tone(1400, 0.05, 0.05, "triangle");
}
export function chime() {
  buzz([10, 40, 10]);
  tone(660, 0.18, 0.08, "sine");
  setTimeout(() => tone(990, 0.22, 0.07, "sine"), 110);
}
