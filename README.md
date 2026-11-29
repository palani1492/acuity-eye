# Acuity: a family eye test you talk to

A phone eye test for Indian homes. Prop the phone up, stand 3 metres back and say which way the **E** points, in Tamil, Hindi, Kannada or English, or tap. It measures each eye, retests a weak eye with a pinhole, checks reading vision, asks five safety questions and tells the family what to do next, in their language.

**Live:** https://acuity-eye.vercel.app · **No mic?** https://acuity-eye.vercel.app/?sample=1 · **Judges:** [JUDGES.md](JUDGES.md)

## Why
- 74 million Indians have vision impairment; 97% of it is avoidable, mostly through glasses or cataract surgery (RAAB 2015–19, Vashist 2022).
- In the same survey, 74% of people aged 50 and over had uncorrected near vision: small print was hard and they had no reading glasses.
- Detection is not the only gap. 20–67% of children don't wear the glasses they were given. Families need a reason and a next step, in their own language.
- Existing phone tests (Peek Acuity, WHOeyes) are tap or swipe tests run by a health worker. Nobody does this by voice in Indian languages.

## What it does
| Step | How |
|---|---|
| Screen size | Hold a bank or Aadhaar card to the screen and match the box |
| Distance | 3 m by tape, 5 floor tiles of 60 cm, or arm spans |
| Preview: camera distance guard | Optional. The front camera reads the eye gap and says Come closer / Step back / Stop (±15%). An estimate only: it never changes the score or blocks the test. Frames stay on the phone |
| Distance vision, each eye | Tumbling E, logMAR steps 6/60 → 6/6, WHO rule (more than half right per line) |
| Pinhole retest | If an eye is weak: improves → glasses likely; doesn't → see a doctor |
| Reading vision | N-sizes at 40 cm, with a reading-glasses power to try by age |
| Safety questions | Sudden loss, curtain, pain, injury → "Go to an eye hospital today" |
| Extra checks | Colour plates, Amsler grid, line clock (astigmatism), red-green check (a short-sight hint) |
| See what they see | The result shows a bus board blurred to the person's sight next to a sharp one, and a colour-blind preview if the plates suggest it |
| Preview: prescription from a photo | Take or pick a photo of a printed glasses slip; it is read on the phone (no upload), you check every number in a form, and it is saved on the phone only. Typing it in works too. Shown on the result, with a hint if the slip is over a year old and an eye is below the pass line. Handwritten slips may not read |
| Family result | Traffic light, what it means, where to go free, WhatsApp share, calendar re-check |
| Screener mode | A teacher or ASHA tests a class: the child points, the adult swipes or taps; fixed line, refer list, CSV |

## How the voice works
1. **Browser speech** (keyless): answers are matched against per-language word tables, including English loanwords ("லெஃப்ட்") and sound-alike keys (`web/src/answers.ts`).
2. **Sarvam speech-to-text**, when the server has `SARVAM_API_KEY` (`server/`).
3. **Own-voice matcher** (`web/src/voicekey.ts`, research module): built and evaluated offline (MFCC + DTW, the person says each word twice), but not yet wired into the app. It failed our own 90% kill rule, so it stays out until real-speaker tests (Round 3).
4. **Taps always work.** Unclear speech is asked again and never scored as wrong.

The prompts are recorded Sarvam Bulbul clips in 4 languages (`web/public/audio/`), so phones without a Tamil or Kannada voice still speak.

## Evidence (synthetic so far)
- 10,000 virtual eyes per scenario through the real staircase: 99.5% within 1 line; a 6/18-or-worse eye passes 0.11% of the time (CI gate: under 0.5%). `eval/results/patients.md`
- Own-voice matcher, held-out takes at 10 dB noise: 75–93% correct, 0–2.5% wrong-confident. `eval/voicekey/RESULTS.md`
- 150 unit tests, 44 browser tests (phone and laptop), CI on every push.
- The real-people check is planned for Round 3: [docs/VALIDATION-PLAN.md](docs/VALIDATION-PLAN.md). Safety rules: [docs/SAFETY.md](docs/SAFETY.md).

## Run
```bash
npm ci
npm run dev          # http://localhost:5173
npm run check        # TypeScript + unit tests + simulated-patient gate
npx playwright test  # browser tests, speech stubbed
docker compose up    # http://localhost:3000, works with no key
```
Optional: `SARVAM_API_KEY` in `.env` enables server speech-to-text. `DAILY_STT_CAP` limits calls per day (default 3000).

## Stack
Vite + TypeScript PWA (works offline after the first visit), Express server, Vercel. Face detection for the distance preview: MediaPipe Tasks Vision (`@mediapipe/tasks-vision`, `blaze_face_short_range`), loaded only when the button is pressed, with its wasm and model served from this site (the wasm is copied from `node_modules` at build time). On-device OCR for the prescription preview: tesseract.js (worker, core and English model self-hosted, loaded only when a photo is used). Dependencies that touch the network: the browser's speech recogniser, and Sarvam (optional).

Screening only. Not a prescription.
