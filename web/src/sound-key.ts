/**
 * A rough, script-independent "sound key" for short spoken commands.
 * Speech-to-text often returns a near-miss of a command word ("पीचे जाओ" for "पीछे जाओ", "అగ్లా" for "అగలా"):
 * a wrong aspirate, a stray virama, a doubled consonant, a changed vowel. The key keeps the consonant skeleton
 * (voiced/unvoiced, aspirated, retroflex/dental and doubled consonants merge) and the vowels as a lighter layer,
 * the same way for Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam and Latin,
 * so "அடுத்து", "aduthu" and "अडुत्थु" all give the same key.
 *
 * Symbols: UPPERCASE letter = consonant class, lowercase letter = vowel (a i u e o).
 */

/** Consonant classes, by offset (0x15..0x39) inside an Indic block. The blocks are laid out in parallel. */
//          क ख ग घ ङ  च छ ज झ ञ  ट ठ ड ढ ण  त थ द ध न  (ऩ) प फ ब भ म  य र ऱ ल ळ ऴ व  श ष स ह
const CONSONANT_ROW = 'KKKKNCCCCNTTTTNTTTTNNPPPPMYRRLLLVSSSH';
/** Vowel signs and independent vowels, by offset, mapped to a vowel letter ('' = none). */

const BLOCK_STARTS = [0x0900, 0x0980, 0x0a00, 0x0a80, 0x0b00, 0x0b80, 0x0c00, 0x0c80, 0x0d00];

function indicBlock(cp: number): number {
  for (const b of BLOCK_STARTS) if (cp >= b && cp < b + 0x80) return b;
  return -1;
}

/** Vowel letter for an Indic vowel sign or independent vowel at `off` in its block, or '' if not a vowel. */
function indicVowel(off: number): string {
  if (off === 0x05 || off === 0x06) return 'a';
  if (off === 0x07 || off === 0x08 || off === 0x0b || off === 0x0c) return 'i';
  if (off === 0x09 || off === 0x0a) return 'u';
  if (off >= 0x0d && off <= 0x10) return 'e';
  if (off >= 0x11 && off <= 0x14) return 'o';
  // Vowel signs: 0x3E-0x4C (aa i ii u uu r.. e ee ai o oo au), plus Tamil/Malayalam/Telugu/Kannada shapes in the same range.
  if (off === 0x3e || off === 0x3f || off === 0x40) return off === 0x3e ? 'a' : 'i';
  if (off === 0x41 || off === 0x42 || off === 0x43 || off === 0x44) return 'u';
  if (off >= 0x45 && off <= 0x48) return 'e';
  if (off >= 0x49 && off <= 0x4c) return 'o';
  if (off === 0x56 || off === 0x57) return 'e';
  return '';
}

const LATIN_CONS: Record<string, string> = {
  k: 'K', g: 'K', q: 'K', x: 'K', c: 'K', j: 'C', z: 'C', t: 'T', d: 'T', n: 'N', p: 'P', b: 'P', f: 'P', m: 'M',
  y: 'Y', r: 'R', l: 'L', v: 'V', w: 'V', s: 'S',
};

function latinKey(word: string): string {
  let w = word
    .replace(/ch/g, 'C')
    .replace(/sh/g, 'S')
    .replace(/c(?=[ei])/g, 'S') // soft c
    .replace(/([kgtdpb])h/g, '$1')
    .replace(/th/g, 't')
    .replace(/ph/g, 'p')
    .replace(/ng/g, 'n')
    .replace(/h/g, '');
  let out = '';
  for (const ch of w) {
    if (ch >= 'A' && ch <= 'Z') out += ch;
    else if (LATIN_CONS[ch]) out += LATIN_CONS[ch];
    else if ('aeiou'.includes(ch)) out += ch;
    else if (ch === 'y') out += 'Y';
  }
  return out;
}

function indicKey(word: string): string {
  let out = '';
  const chars = [...word];
  for (let i = 0; i < chars.length; i++) {
    const cp = chars[i].codePointAt(0)!;
    const b = indicBlock(cp);
    if (b < 0) {
      out += latinKey(chars[i]);
      continue;
    }
    const off = cp - b;
    if (off >= 0x15 && off <= 0x39) {
      out += CONSONANT_ROW[off - 0x15] === 'H' ? '' : CONSONANT_ROW[off - 0x15] ?? '';
      const nx = chars[i + 1]?.codePointAt(0);
      const noff = nx !== undefined && indicBlock(nx) === b ? nx - b : -1;
      // inherent 'a' (silent at the end of a word in the northern scripts)
      const silentFinal = b <= 0x0b00 && (nx === undefined || indicBlock(nx) !== b);
      if (noff !== 0x4d && !(noff >= 0x3e && noff <= 0x4c) && noff !== 0x56 && noff !== 0x57 && !silentFinal) out += 'a';
    } else if (off === 0x02 || off === 0x01 || off === 0x03) {
      out += off === 0x03 ? '' : 'N'; // anusvara / candrabindu = nasal
    } else if (off >= 0x58 && off <= 0x5f) {
      out += off === 0x5c || off === 0x5d ? 'R' : off === 0x5b ? 'C' : 'K'; // nukta consonants
    } else {
      out += indicVowel(off);
    }
  }
  return out;
}

/** Sound key of a whole utterance: words joined, doubled consonants and vowel runs collapsed. */
export function soundKey(text: string): string {
  const words = text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[‌‍]/g, '')
    .replace(/['’`]/g, '')
    .split(/[^\p{L}\p{M}]+/u)
    .filter(Boolean);
  let key = '';
  for (const w of words) key += /[ऀ-෿]/.test(w) ? indicKey(w) : latinKey(w);
  return key.replace(/([A-Z])\1+/g, '$1').replace(/([aeiou])[aeiou]+/g, '$1');
}
