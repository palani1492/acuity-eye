import { sharedAudioContext } from './mic';

let ctx: AudioContext | null = null;

/** A short soft tone that means "your turn". Uses Web Audio, so it plays even when speech voices are missing. */
export function beep(freq = 880, ms = 120): void {
  try {
    ctx ??= sharedAudioContext() ?? new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + ms / 1000 + 0.02);
  } catch {
    /* no audio: silent */
  }
}

/** Three rising notes: "this part is done, come back to the phone". Heard from across the room in any language. */
export function chime(): void {
  [660, 880, 1175].forEach((f, i) => setTimeout(() => beep(f, 180), i * 160));
}
