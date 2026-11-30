# Language review status

Honest state of every language's text, as of 30 Nov 2026. Nothing here has been reviewed by a native speaker yet.

## What is in the app

| Language | Screen text (`web/src/data/copy.json`) | Spoken prompts | Answer words (voice matching) |
|---|---|---|---|
| English (en) | 387 keys, written by me | 30 Bulbul clips | tested (`eval/`) |
| Tamil (ta) | 387 keys, machine translation of the English | 30 Bulbul clips | tested (`eval/`) |
| Hindi (hi) | 387 keys, machine translation of the English | 30 Bulbul clips | tested (`eval/`) |
| Kannada (kn) | 387 keys, machine translation of the English | 30 Bulbul clips | tested (`eval/`) |
| Telugu, Bengali, Marathi, Gujarati, Odia, Malayalam, Punjabi | no text: the screens show English (`tier: 2` in `web/src/langs.ts`, marked "beta" in the picker) | none (browser voice only) | direction and yes/no tables for Telugu; not measured |

## Who wrote what

- I wrote the English.
- Tamil, Hindi and Kannada are machine translations of that English. No native speaker has checked them yet, including the sight-simulator and colour-blind copy, the brightness checklist (`prep.*`) and the voice-status badge (`vs.*`).
- The same holds for the core screens (cover, distance, eye test, result). When a native speaker reviews a language, add their name and date here.
- Do not claim "native-reviewed" anywhere (deck, README, video) until the checklist below is done and signed.

## How the spoken clips were made

- 30 prompts (`scripts/spoken-keys.json`) x 4 languages, rendered with Sarvam Bulbul v3, speaker `priya`, by `scripts/render-audio.mjs` (22 in commit c641f94, about Rs 18, and 8 more in commit 32f04f7). The key is needed only to render, never to run the app.
- Output is `web/public/audio/<lang>/<key>.mp3`. `scripts/audio-manifest.json` stores a hash of each text, and `tests/audio.test.ts` fails when copy changes and the clip does not.
- Only text without `{placeholders}` is recorded. Names and numbers use the browser voice.
- Nobody has listened to every clip with a native ear for pronunciation, pace or tone. Bulbul is a good Indian-language voice, but it is still a synthetic voice.
- If a clip is missing, the app uses the phone's own voice, then silent text.

## Reviewer checklist

One native speaker per language (Tamil, Hindi, Kannada), ideally someone who is not a clinician and has not seen the English.

1. Read the screens in order: home, details, card size, distance (with the new checklist), cover, eye test, pinhole, reading check, five safety questions, result, share text. Mark any line that is wrong, stiff, or not what a family says at home.
2. Check the safety lines most closely: "go today" (red result), the five red-flag questions, and "Screening only. Not a prescription." Meaning must not soften or harden.
3. Check the four direction words (up, down, left, right) and "can't see" are the words people really say. Note any common alternative; the voice tables in `web/src/answers.ts` should accept it.
4. Check yes/no and the digit words used in the questions.
5. Listen to the 30 clips for the language. Mark wrong pronunciation, wrong stress, too fast, too formal. Say which line to re-render.
6. Check numbers, units ("3 m", "6/12") and names read sensibly.
7. Check the script is right (no mixed English where a normal word exists) and nothing is cut off at 440 px wide.
8. Send back a list of fixes by key (`dist.title`, `voice.again`, ...). After edits run `npm run render-audio -- --yes` for any spoken key, then `npm run check`.
9. Record reviewer name, language, date and what was covered below.

| Language | Reviewer | Date | Covered | Result |
|---|---|---|---|---|
| ta | none yet | | | |
| hi | none yet | | | |
| kn | none yet | | | |
