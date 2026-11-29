/**
 * One microphone stream for the whole page session. Opened once (inside the first tap), never re-acquired:
 * re-asking for the mic on every loop is slow and, on iPhone, can re-prompt or drop audio.
 */
let stream: MediaStream | null = null;
let ac: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let buf: Float32Array<ArrayBuffer> | null = null;
let opening: Promise<boolean> | null = null;

export function canUseMic(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
}

export function micStream(): MediaStream | null {
  return stream && stream.getAudioTracks().some((t) => t.readyState === 'live') ? stream : null;
}

/** Create and resume the AudioContext; call inside any tap so the level meter and voice detector run (iOS/Chrome). */
export function primeAudioContext(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const Ctor: typeof AudioContext = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctor) return;
    ac ??= new Ctor();
    void ac.resume();
  } catch {
    ac = null;
  }
}

/** Call from a tap: creates and resumes the AudioContext in the gesture, then asks for the mic once. */
export function openMic(): Promise<boolean> {
  if (micStream()) return Promise.resolve(true);
  if (opening) return opening;
  if (!canUseMic()) return Promise.resolve(false);
  primeAudioContext();
  opening = navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
    .then((s) => {
      stream = s;
      if (ac) {
        analyser = ac.createAnalyser();
        analyser.fftSize = 1024;
        ac.createMediaStreamSource(s).connect(analyser);
        buf = new Float32Array(analyser.fftSize);
      }
      return true;
    })
    .catch(() => false)
    .finally(() => {
      opening = null;
    });
  return opening;
}

/** The page's shared AudioContext (created in the first tap), or null. Reusing it avoids a second, suspended context on iPhone. */
export function sharedAudioContext(): AudioContext | null {
  if (ac?.state === 'suspended') void ac.resume();
  return ac && ac.state !== 'closed' ? ac : null;
}

/** Root-mean-square of the current mic frame, about 0 (silence) to 0.3 (loud speech). 0 when no analyser. */
export function micRms(): number {
  if (!analyser || !buf) return 0;
  if (ac?.state === 'suspended') void ac.resume();
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

/** Best recording format: Safari records audio/mp4, Chrome/Firefox webm/opus. Sarvam accepts both. */
export function recorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  for (const m of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}
