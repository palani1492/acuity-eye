import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import copy from '../web/src/data/copy.json';

// A screening app must never tell anyone their eyes are fine or "normal".
// Scans every string in every language of copy.json (all UI, result, verdict
// and spoken-clip text live there; clip-index.json holds only hashes).
const LANGS = ['en', 'ta', 'hi', 'kn'] as const;
const C = copy as Record<string, Record<string, string>>;

const BANNED: Record<(typeof LANGS)[number], string[]> = {
  en: ['normal', 'perfect', 'healthy', 'nothing to worry', 'no problem', "you're fine", 'your eyes are fine', 'all clear', 'safe', 'fine'],
  ta: ['சாதாரண', 'பிரச்சனை இல்லை', 'பிரச்சினை இல்லை', 'ஆரோக்கியமான', 'கவலைப்பட ஒன்றுமில்லை', 'சரியாக இருக்கிறது', 'பாதுகாப்பான', 'நலமாக'],
  hi: ['सामान्य', 'ठीक है', 'कोई समस्या नहीं', 'स्वस्थ', 'चिंता की कोई बात नहीं', 'सब ठीक', 'सही है', 'सुरक्षित', 'बिल्कुल सही'],
  kn: ['ಸಾಮಾನ್ಯ(?!ವಾಗಿ)', 'ಸಮಸ್ಯೆ ಇಲ್ಲ', 'ಆರೋಗ್ಯಕರ', 'ಚಿಂತೆ ಇಲ್ಲ', 'ಚಿಂತೆಪಡಬೇಕಾಗಿಲ್ಲ', 'ಎಲ್ಲವೂ ಸರಿ', 'ಸುರಕ್ಷಿತ'],
};

// Latin: whole word. Indic scripts have no reliable \b (combining marks), so use
// a Unicode letter/mark lookbehind (blocks "abnormal"-style prefixes such as असामान्य)
// and allow suffixes, which are common in Tamil and Kannada.
const LET = '\\p{L}\\p{M}\\p{N}';
function re(lang: string, word: string): RegExp {
  const w = word.replace(/[.*+?^${}|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'); // ( ) | stay regex (used for "ಸಾಮಾನ್ಯ(?!ವಾಗಿ)", Kannada for "generally")
  return lang === 'en'
    ? new RegExp(`(?<![${LET}])${w}(?![${LET}])`, 'iu')
    : new RegExp(`(?<![${LET}])${w}`, 'u');
}

// Allowed keys (all languages, or one if `lang` is set). Each exception names the string and why it is not about the eyes.
const ALLOW: { key: string; lang?: string; why: string }[] = [
  { key: 'sim.colourNormal', why: 'label for the normal-colour-vision picture in the colour-blindness simulator, not a verdict on the user' },
  { key: 'sim.colourAlt', why: 'alt text for the same picture: "normal colours" vs how red-green weakness looks' },
  { key: 'sim.otherTitle', why: 'Kannada "ಸಾಮಾನ್ಯ ಉದಾಹರಣೆಗಳು" = "general examples" of eye conditions, not a verdict' },
  { key: 'sim.otherNote', why: 'Kannada "general examples" of what an eye doctor looks for' },
  { key: 'vad.hint', why: 'the "normal" (default) speech detector in settings, nothing to do with eyes' },
  { key: 'opt.chart.e', why: 'Hindi/Kannada "सामान्य" = the standard (default) chart option in a menu' },
  { key: 'opt.headNext', why: '"standard E chart" (Hindi/Kannada/Tamil "सामान्य/ಸಾಮಾನ್ಯ/சாதாரண" = ordinary chart), not a verdict' },
  { key: 'opt.head', why: 'says the preview chart CANNOT give an all-clear (quotes the phrase to deny it)' },
  { key: 'res.colourRg', lang: 'kn', why: 'Kannada "common and harmless" about red-green colour weakness; it still says tell the optometrist' },
  { key: 'res.readers', lang: 'kn', why: 'Kannada "ಸಾಮಾನ್ಯವಾಗಿ" = "generally" (reading glasses generally help)' },
  { key: 'res.nearYoung', lang: 'kn', why: 'Kannada "this is not a usual change under 40", says see an optometrist' },
  { key: 'res.duoRed', lang: 'kn', why: 'Kannada "glasses generally help"' },
  { key: 'np.body', lang: 'kn', why: 'Kannada "those who usually wear glasses" (ordinary habit, not a verdict)' },
  { key: 'res.diabetes', lang: 'en', why: '"even when sight feels fine" warns that feeling fine is not enough' },
  { key: 'cam.denied', lang: 'en', why: '"That is fine" is about using a tape instead of the camera guide, not the eyes' },
  { key: 'cam.failed', lang: 'en', why: '"That is fine" is about using a tape instead of the camera guide, not the eyes' },
];

function hits(): string[] {
  const out: string[] = [];
  for (const [key, byLang] of Object.entries(C))
    for (const lang of LANGS) {
      const text = byLang[lang];
      if (typeof text !== 'string') continue;
      for (const word of BANNED[lang]) {
        if (!re(lang, word).test(text)) continue;
        if (ALLOW.some((a) => a.key === key && (!a.lang || a.lang === lang))) continue;
        out.push(`${key} [${lang}] "${word}": ${text}`);
      }
    }
  return out;
}

describe('no reassurance in any language', () => {
  it('covers all four languages and a real string table', () => {
    expect(Object.keys(C).length).toBeGreaterThan(100);
    for (const l of LANGS) expect(BANNED[l].length).toBeGreaterThan(5);
  });
  it('no string in en/ta/hi/kn says the eyes are normal, fine, healthy, perfect, safe or all clear', () => {
    expect(hits()).toEqual([]);
  });
  it('every allowlist entry is still needed and has a reason', () => {
    for (const a of ALLOW) {
      expect(a.why.length).toBeGreaterThan(10);
      expect(C[a.key], `${a.key} missing; remove its allowlist entry`).toBeTruthy();
    }
  });
  it('word boundaries: abnormal and words inside other words do not match', () => {
    expect(re('en', 'normal').test('abnormal')).toBe(false);
    expect(re('en', 'safe').test('safely')).toBe(false);
    expect(re('en', 'normal').test('Normal room lights')).toBe(true);
    expect(re('hi', 'सामान्य').test('असामान्य')).toBe(false);
    expect(re('hi', 'सामान्य').test('आँखें सामान्य हैं')).toBe(true);
  });
  it('the scanner catches reassurance (self-check)', () => {
    expect(re('en', "you're fine").test("Good news, you're fine.")).toBe(true);
    expect(re('ta', 'சாதாரண').test('கண்கள் சாதாரணமாக உள்ளன')).toBe(true);
    expect(re('kn', 'ಸಾಮಾನ್ಯ').test('ಕಣ್ಣು ಸಾಮಾನ್ಯ')).toBe(true);
  });
  it('the result pass text keeps the screening caveat', () => {
    const joined = JSON.stringify(C);
    expect(joined).toMatch(/not a (full )?(eye )?(exam|prescription)|Screening only/i);
  });
});
