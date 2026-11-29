/** The heavy half of the optional Silero detector: @ricky0123/vad-web + onnxruntime-web. Imported lazily by vad.ts only. */
import { MicVAD } from '@ricky0123/vad-web';
import { micStream, sharedAudioContext } from './mic';
import { VAD_BASE, type SpeechDetector, type VadCallbacks, type VadOptions } from './vad';

export async function createEngine(cb: VadCallbacks, o: VadOptions): Promise<SpeechDetector> {
  const stream = micStream();
  if (!stream) throw new Error('no mic stream');
  const vad = await MicVAD.new({
    model: 'v5',
    baseAssetPath: VAD_BASE,
    onnxWASMBasePath: VAD_BASE,
    startOnLoad: false,
    redemptionMs: o.redemptionMs,
    minSpeechMs: o.minSpeechMs,
    preSpeechPadMs: 200,
    audioContext: sharedAudioContext() ?? undefined,
    // Reuse the page's one mic stream; never stop its tracks or ask again.
    getStream: async () => micStream() ?? stream,
    pauseStream: async () => {},
    resumeStream: async () => micStream() ?? stream,
    ortConfig: (ort) => {
      ort.env.logLevel = 'error';
      ort.env.wasm.numThreads = 1; // no cross-origin isolation needed
    },
    onSpeechRealStart: cb.onRealStart,
    onSpeechEnd: cb.onEnd,
    onVADMisfire: cb.onMisfire,
  });
  return { start: () => vad.start(), destroy: () => vad.destroy() };
}
