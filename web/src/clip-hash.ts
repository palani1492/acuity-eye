import index from './data/clip-index.json';

/** Short text hash (FNV-1a). scripts/audio-lib.mjs has the same function and writes data/clip-index.json. */
export function clipHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

/**
 * True if a recorded clip exists for this key and language AND was recorded from exactly this text.
 * A clip whose copy changed after recording would say other words than the screen shows, so the app speaks the text instead.
 */
export function clipIsCurrent(lang: string, clipId: string, text: string): boolean {
  return (index as Record<string, string>)[`${lang}/${clipId}`] === clipHash(text);
}
