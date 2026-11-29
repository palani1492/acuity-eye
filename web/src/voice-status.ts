import { h } from './ui';
import type { CopyKey } from './i18n';

export type VoicePath = 'sarvam' | 'browser' | 'own' | 'off' | 'sample';
export type LiveMode = 'server' | 'browser' | 'none';

export interface PathInput {
  sample: boolean;
  /** settings.voice */
  voiceSetting: boolean;
  /** Any speech path exists on this device (voiceSupported()). */
  supported: boolean;
  /** What the listener is really using, once one exists; null before that. */
  live: LiveMode | null;
  /** /api/config said the server has a speech key. */
  serverStt: boolean;
  canMic: boolean;
  browserRec: boolean;
  /** The offline own-voice matcher (voicekey) is enrolled and in use. Not wired into the app yet. */
  own?: boolean;
}

/** Which speech path is live, in plain terms. Pure, so it is unit-tested. */
export function voicePath(i: PathInput): VoicePath {
  if (i.sample) return 'sample';
  if (!i.voiceSetting || !i.supported) return 'off';
  if (i.own) return 'own';
  if (i.live === 'server') return 'sarvam';
  if (i.live === 'browser') return 'browser';
  if (i.live === 'none') return 'off';
  if (i.serverStt && i.canMic) return 'sarvam';
  return i.browserRec ? 'browser' : 'off';
}

const KEY: Record<VoicePath, CopyKey> = {
  sarvam: 'vs.sarvam',
  browser: 'vs.browser',
  own: 'vs.own',
  off: 'vs.off',
  sample: 'vs.sample',
};
export const voiceKey = (p: VoicePath): CopyKey => KEY[p];

// What the most recent Listener is using. listen.ts reports it, including the switch to the browser after a 429/501/502.
let live: LiveMode | null = null;
const subs = new Set<() => void>();
/** Redraw every badge (the server config arrives after the first screen). */
export const refreshVoiceBadges = () => subs.forEach((f) => f());

export function reportLiveMode(m: LiveMode | null) {
  if (m === live) return;
  live = m;
  subs.forEach((f) => f());
}

/**
 * A small, quiet pill: "Voice: Sarvam" etc. `read()` gives the current inputs. It redraws when the listener
 * changes path, and is a polite live region so a fallback is announced once without interrupting.
 */
export function voiceBadge(tx: (k: CopyKey) => string, read: () => Omit<PathInput, 'live'>, useLive = true): HTMLElement {
  const el = h('span', { class: 'voice-badge', 'data-testid': 'voice-badge', role: 'status', 'aria-live': 'polite' });
  const draw = () => {
    const p = voicePath({ ...read(), live: useLive ? live : null });
    el.dataset.path = p;
    el.textContent = tx(voiceKey(p));
  };
  draw();
  let seen = false; // forget the badge once it has been in the page and then left it
  const sub = () => {
    if (el.isConnected) (seen = true), draw();
    else if (seen) subs.delete(sub);
  };
  subs.add(sub);
  return el;
}
