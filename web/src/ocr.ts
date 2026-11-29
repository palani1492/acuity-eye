/**
 * On-device OCR for the glasses prescription preview. tesseract.js loads only when this is called, and the worker,
 * core and English model come from /ocr/ on our own origin (see ocrAssets in vite.config.ts). The photo never leaves the phone.
 */

const MAX_SIDE = 2000;

/** Shrink big phone photos before OCR: faster, and the recogniser does not need more. Respects EXIF rotation. */
async function prepare(file: Blob): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'));
  } catch {
    return file;
  }
}

/** Read the text in a photo. `onProgress` gets 0..1. Rejects if the photo cannot be read. */
export async function readText(file: Blob, onProgress?: (p: number) => void): Promise<string> {
  const { createWorker, OEM } = await import('tesseract.js');
  const base = `${location.origin}/ocr`;
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: `${base}/lang`,
    cacheMethod: 'none',
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.(m.progress);
    },
  });
  try {
    await worker.setParameters({ preserve_interword_spaces: '1' });
    const { data } = await worker.recognize(await prepare(file));
    return data.text;
  } finally {
    await worker.terminate();
  }
}
