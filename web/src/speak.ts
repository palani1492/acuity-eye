import { langInfo, type Lang } from './langs';
import { clipIsCurrent } from './clip-hash';
import { micStream } from './mic';

/**
 * iPhone Safari mutes a live mic stream whenever speechSynthesis speaks (WebKit bug 218815): the page loses the mic and
 * Safari shows "Start Using Microphone" / asks again. So while the mic is open the app never uses speechSynthesis;
 * the pre-rendered clips (an <audio> element, which does not mute it) carry the voice, and the screen shows the text.
 */
const iosWebKit = () =>
  typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const micLive = () => iosWebKit() && !!micStream();

export type SpeakResult = 'audio' | 'tts' | 'none';

let currentAudio: HTMLAudioElement | null = null;
/** One reused element: iPhone Safari only lets an element play by itself after it has played once inside a tap. */
let player: HTMLAudioElement | null = null;
const SILENCE = 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4LjI5LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjU0AAAAAAAAAAAAAAAAJAAAAAAAAAAAAYYoRBqpAAAAAAD/+xDEAAPAAAGkAAAAIAAANIAAAARMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EMQpg8AAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==';

/** Call inside the first tap: unlocks clip playback and speech synthesis for the rest of the session (iOS). */
export function unlockAudio(): void {
  try {
    if (typeof Audio !== 'undefined') {
      player ??= new Audio();
      player.src = SILENCE;
      void player.play()?.catch?.(() => {});
    }
    if (!micLive() && typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined') {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speechSynthesis.speak(u);
    }
  } catch {
    /* best effort */
  }
}
let cancelCurrent: (() => void) | null = null;
/** Bumped by every stop: a clip or voice that was still loading checks it and stays silent. */
let gen = 0;

/** Base URL for pre-rendered clips: <base>/<lang>/<clipId>.mp3 */
export const AUDIO_BASE = '/audio';

/**
 * Speak one clip. Order: pre-rendered audio file → speechSynthesis voice for the language → nothing.
 * Resolves when playback ends (or immediately with 'none').
 */
export async function speakStep(clipId: string, text: string, lang: Lang): Promise<SpeakResult> {
  stopSpeaking();
  const my = gen;
  setSpeaking(true);
  try {
    // A clip recorded from other words than the screen shows (copy edited since) is skipped: the text is spoken instead.
    if (clipIsCurrent(lang, clipId, text) && (await playAudio(`${AUDIO_BASE}/${lang}/${clipId}.mp3`))) return 'audio';
    if (my !== gen) return 'none'; // stopped while the clip was loading
    if (await speakTts(text, lang, my)) return 'tts';
    return 'none';
  } finally {
    if (my === gen) setSpeaking(false); // a newer prompt owns the flag once gen has moved on
  }
}

/** <html data-speaking> is on while a prompt plays (the doctor-talking cue); every stop and every exit path clears it. */
function setSpeaking(on: boolean): void {
  try {
    if (typeof document === 'undefined') return;
    if (on) document.documentElement.setAttribute('data-speaking', '');
    else document.documentElement.removeAttribute('data-speaking');
  } catch {
    /* best effort */
  }
}

export function stopSpeaking(): void {
  gen++;
  setSpeaking(false);
  // Pause before cancelling: cancelling clears currentAudio, which used to leave the clip playing.
  const playing = currentAudio;
  currentAudio = null;
  try {
    playing?.pause();
  } catch {
    /* ignore */
  }
  cancelCurrent?.();
  cancelCurrent = null;
  // cancel() with nothing queued is skipped: on iPhone any synthesis call can touch the audio session while the mic is open.
  if (typeof speechSynthesis !== 'undefined' && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
}

/** No clip is longer than this; a guard for players that never report the end. */
const MAX_CLIP_MS = 15000;

/**
 * Resolves true when the file played to the end, false if it could not load or play.
 * Never hangs: iPhone Safari can pause a clip without "ended" (for example while the mic is open) or leave play() pending,
 * so a watchdog ends the wait. A clip that has not started in 4 s counts as failed; a started clip gets its length plus 1.5 s.
 */
function playAudio(url: string): Promise<boolean> {
  if (typeof Audio === 'undefined') return Promise.resolve(false);
  return new Promise((resolve) => {
    player ??= new Audio();
    const a = player;
    a.defaultPlaybackRate = SPEECH_RATE; // loading a new src resets playbackRate to this
    a.src = url;
    a.playbackRate = SPEECH_RATE;
    (a as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = true;
    (a as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
    currentAudio = a;
    let started = false;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = (ms: number, ok: boolean) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          a.pause();
        } catch {
          /* ignore */
        }
        finish(ok);
      }, ms);
    };
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      a.onended = a.onerror = a.onpause = null;
      if (currentAudio === a) currentAudio = null;
      if (cancelCurrent === cancel) cancelCurrent = null;
      resolve(ok);
    };
    const cancel = () => finish(true);
    cancelCurrent = cancel;
    a.onended = () => finish(true);
    a.onerror = () => finish(started);
    // Paused by the system (an interruption), not by us: stop waiting. Our own stops go through cancelCurrent first.
    a.onpause = () => {
      if (started && !a.ended) finish(true);
    };
    const onStart = () => {
      started = true;
      const d = Number.isFinite(a.duration) && a.duration > 0 ? (a.duration * 1000) / SPEECH_RATE : MAX_CLIP_MS;
      arm(Math.min(d, MAX_CLIP_MS) + 1500, true);
    };
    arm(4000, false);
    let p: Promise<void> | undefined;
    try {
      p = a.play();
    } catch {
      finish(false);
      return;
    }
    if (p && typeof p.then === 'function') {
      p.then(onStart).catch(() => finish(false));
    } else {
      onStart();
    }
  });
}

/** Wait briefly for voices: Chrome loads them asynchronously. */
let waitedForVoices = false;
function getVoices(): Promise<SpeechSynthesisVoice[]> {
  const now = speechSynthesis.getVoices();
  if (now.length || waitedForVoices) return Promise.resolve(now); // waited once already: do not add 0.8 s to every prompt
  return new Promise((resolve) => {
    const done = () => {
      waitedForVoices = true;
      resolve(speechSynthesis.getVoices());
    };
    speechSynthesis.addEventListener?.('voiceschanged', done, { once: true });
    setTimeout(done, 800);
  });
}

/**
 * Female voices by name (iOS, macOS, Android, Windows). The recorded clips use a female voice (Sarvam "priya"), so a
 * fallback line in a male voice sounds like a second person joining. Names only: the API has no gender field.
 */
const FEMALE = /\b(veena|isha|kajal|lekha|kiyara|vani|soumya|swara|heera|neerja|priya|aditi|raveena|samantha|karen|moira|tessa|serena|victoria|allison|ava|susan|zira|female)\b/i;
const MALE = /\b(rishi|aaron|daniel|fred|alex|arthur|oliver|tom|ravi|hemant|prabhat|male)\b/i;
const QUALITY = /enhanced|premium|natural|neural|online/i;

export function pickVoice(voices: SpeechSynthesisVoice[], lang: Lang): SpeechSynthesisVoice | undefined {
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
  const tag = langInfo(lang).bcp47.toLowerCase();
  const exact = voices.filter((v) => norm(v) === tag);
  const pool = exact.length ? exact : voices.filter((v) => norm(v).startsWith(`${lang}-`) || norm(v) === lang);
  const score = (v: SpeechSynthesisVoice) => (FEMALE.test(v.name) ? 4 : 0) + (MALE.test(v.name) ? -4 : 0) + (QUALITY.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
  return pool.reduce<SpeechSynthesisVoice | undefined>((best, v) => (!best || score(v) > score(best) ? v : best), undefined);
}

/** Clips and the fallback voice play a little faster than they were recorded: fewer seconds per prompt, pitch kept. */
export const SPEECH_RATE = 1.15;

const pickedVoice = new Map<Lang, SpeechSynthesisVoice>();

async function speakTts(text: string, lang: Lang, my: number): Promise<boolean> {
  if (micLive()) return false; // would mute the open mic on iPhone (see micLive)
  if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return false;
  // One fallback voice per language for the whole session, so lines do not switch voice halfway through.
  let voice = pickedVoice.get(lang);
  if (voice === undefined) {
    voice = pickVoice(await getVoices(), lang);
    if (voice) pickedVoice.set(lang, voice);
  }
  if (my !== gen) return true; // stopped while voices were loading: say nothing
  if (!voice) return false; // never read Tamil text with an English voice
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = 1.05; // browser voices are slower than the clips at rate 1
    // Chrome sometimes never fires onend; resolve after a generous estimate.
    const guard = setTimeout(() => finish(), 3000 + text.length * 110);
    const finish = () => {
      clearTimeout(guard);
      u.onend = u.onerror = null;
      resolve(true);
    };
    cancelCurrent = finish;
    u.onend = finish;
    u.onerror = finish;
    speechSynthesis.speak(u);
  });
}

// Leaving the page or hiding the tab stops speech and clears the flag.
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => stopSpeaking());
