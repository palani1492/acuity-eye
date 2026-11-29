import copyJson from './data/copy.json';
import type { Lang } from './langs';

type Copy = Record<string, Partial<Record<Lang, string>>>;
const COPY = copyJson as Copy;

export type CopyKey = keyof typeof copyJson;

/** Text for `key` in `lang`, English when that language has none yet. {placeholders} are filled from `vars`. */
export function t(key: CopyKey, lang: Lang, vars: Record<string, string | number> = {}): string {
  const entry = COPY[key];
  const raw = entry?.[lang] ?? entry?.en ?? key;
  return raw.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

/** Languages that have every key. */
export function completeLangs(): Lang[] {
  const keys = Object.keys(COPY);
  const langs = new Set<Lang>(Object.keys(COPY['app.name']) as Lang[]);
  return [...langs].filter((l) => keys.every((k) => COPY[k][l]));
}
