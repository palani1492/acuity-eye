import type { Page } from '@playwright/test';

/**
 * A stand-in for the browser's SpeechRecognition. Nothing reaches a real speech service in tests.
 * `window.__fakeSay(text)` delivers a final result to the recogniser that is listening now (and returns
 * false when none is). `window.__recStarts` counts start() calls, so tests can see turn-taking.
 */
export async function fakeRecognition(page: Page) {
  await page.addInitScript(() => {
    type R = { onresult: ((e: unknown) => void) | null; onend: (() => void) | null; onerror: unknown; onspeechstart: unknown; lang: string };
    const w = window as unknown as Record<string, unknown>;
    let live: R | null = null;
    w.__recStarts = 0;
    class FakeRec {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: unknown = null;
      onspeechstart: unknown = null;
      start() {
        live = this as unknown as R;
        w.__recStarts = (w.__recStarts as number) + 1;
        w.__recLang = this.lang;
      }
      stop() {
        this.abort();
      }
      abort() {
        if (live === (this as unknown as R)) live = null;
        setTimeout(() => this.onend?.(), 0);
      }
    }
    w.SpeechRecognition = FakeRec;
    w.webkitSpeechRecognition = FakeRec;
    w.__fakeSay = (text: string) => {
      const r = live;
      if (!r) return false;
      live = null;
      const res = Object.assign([{ transcript: text, confidence: 0.9 }], { isFinal: true });
      r.onresult?.({ results: [res], resultIndex: 0 });
      setTimeout(() => r.onend?.(), 0);
      return true;
    };
  });
}
