const STT_URL = 'https://api.sarvam.ai/speech-to-text';

/**
 * Send one short clip (≤30 s) to Sarvam Saaras v4.
 * codemix keeps English words in Latin and Indic words in script, which suits Tanglish/Hinglish.
 * lang "unknown" lets Sarvam detect the language; the detected code comes back as `lang`.
 * @param {{ key: string, audio: Buffer, mime: string, lang: string, fetchImpl?: typeof fetch }} o
 * @returns {Promise<{ text: string, lang: string | null }>}
 */
export async function sarvamTranscribe({ key, audio, mime, lang, fetchImpl = fetch }) {
  const form = new FormData();
  form.set('model', 'saaras:v4');
  form.set('mode', 'codemix');
  form.set('language_code', lang);
  const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('m4a') ? 'mp4' : mime.includes('wav') ? 'wav' : 'webm';
  form.set('file', new Blob([audio], { type: mime }), `clip.${ext}`);
  const res = await fetchImpl(STT_URL, {
    method: 'POST',
    headers: { 'api-subscription-key': key },
    body: form,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`sarvam ${res.status}`);
  const body = /** @type {{ transcript?: string, language_code?: string | null }} */ (await res.json());
  return { text: body.transcript ?? '', lang: body.language_code ?? null };
}
