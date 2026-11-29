export const KEYS = ['up', 'down', 'left', 'right', 'cantsee'] as const;
export type Key = (typeof KEYS)[number];

export interface VoiceSpec {
  id: string;
  lang: string;
  voice: string;
  words: Record<Key, string>;
  oov: string[];
}

export const VOICES: VoiceSpec[] = [
  { id: 'en-rishi', lang: 'en', voice: 'Rishi', words: { up: 'up', down: 'down', left: 'left', right: 'right', cantsee: "can't see" }, oov: ['hello', 'thank you', 'water', 'ready'] },
  { id: 'en-tara', lang: 'en', voice: 'Tara', words: { up: 'up', down: 'down', left: 'left', right: 'right', cantsee: "can't see" }, oov: ['hello', 'thank you', 'water', 'ready'] },
  { id: 'ta-vani', lang: 'ta', voice: 'Vani', words: { up: 'மேலே', down: 'கீழே', left: 'இடது', right: 'வலது', cantsee: 'தெரியல' }, oov: ['வணக்கம்', 'நன்றி', 'தண்ணீர்', 'சரி'] },
  { id: 'hi-lekha', lang: 'hi', voice: 'Lekha', words: { up: 'ऊपर', down: 'नीचे', left: 'बाएँ', right: 'दाएँ', cantsee: 'नहीं दिख रहा' }, oov: ['नमस्ते', 'धन्यवाद', 'पानी', 'ठीक है'] },
  { id: 'kn-soumya', lang: 'kn', voice: 'Soumya', words: { up: 'ಮೇಲೆ', down: 'ಕೆಳಗೆ', left: 'ಎಡ', right: 'ಬಲ', cantsee: 'ಕಾಣಿಸ್ತಿಲ್ಲ' }, oov: ['ನಮಸ್ಕಾರ', 'ಧನ್ಯವಾದ', 'ನೀರು', 'ಸರಿ'] },
  { id: 'te-geeta', lang: 'te', voice: 'Geeta', words: { up: 'పైకి', down: 'కిందికి', left: 'ఎడమ', right: 'కుడి', cantsee: 'కనిపించట్లేదు' }, oov: ['నమస్కారం', 'ధన్యవాదాలు', 'నీళ్ళు', 'సరే'] },
];

export const TAKES = 10;
export const RATES = Array.from({ length: TAKES }, (_, i) => Math.round(140 + (80 * i) / (TAKES - 1)));
export const OOV_RATES = [150, 180, 210];
