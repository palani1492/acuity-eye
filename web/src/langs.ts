export type Lang = 'en' | 'ta' | 'hi' | 'bn' | 'mr' | 'te' | 'gu' | 'kn' | 'or' | 'ml' | 'pa';

export interface LangInfo {
  code: Lang;
  /** BCP-47 tag for Web Speech / speechSynthesis. */
  bcp47: string;
  /** Name in its own script. */
  native: string;
  /** English name. */
  english: string;
  /** 1 = measured: answer words have a recognition eval and recorded prompts. 2 = UI text only (machine-translated, "beta"). */
  tier: 1 | 2;
}

export const LANGS: LangInfo[] = [
  { code: 'ta', bcp47: 'ta-IN', native: 'தமிழ்', english: 'Tamil', tier: 1 },
  { code: 'hi', bcp47: 'hi-IN', native: 'हिन्दी', english: 'Hindi', tier: 1 },
  { code: 'en', bcp47: 'en-IN', native: 'English', english: 'English', tier: 1 },
  { code: 'kn', bcp47: 'kn-IN', native: 'ಕನ್ನಡ', english: 'Kannada', tier: 1 },
  { code: 'te', bcp47: 'te-IN', native: 'తెలుగు', english: 'Telugu', tier: 2 },
  { code: 'bn', bcp47: 'bn-IN', native: 'বাংলা', english: 'Bengali', tier: 2 },
  { code: 'mr', bcp47: 'mr-IN', native: 'मराठी', english: 'Marathi', tier: 2 },
  { code: 'gu', bcp47: 'gu-IN', native: 'ગુજરાતી', english: 'Gujarati', tier: 2 },
  { code: 'or', bcp47: 'or-IN', native: 'ଓଡ଼ିଆ', english: 'Odia', tier: 2 },
  { code: 'ml', bcp47: 'ml-IN', native: 'മലയാളം', english: 'Malayalam', tier: 2 },
  { code: 'pa', bcp47: 'pa-IN', native: 'ਪੰਜਾਬੀ', english: 'Punjabi', tier: 2 },
];

export const LANG_CODES = LANGS.map((l) => l.code);

export function langInfo(code: Lang): LangInfo {
  return LANGS.find((l) => l.code === code) ?? LANGS[2];
}

