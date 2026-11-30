# Acuity: a family eye test you talk to

A phone eye test for Indian homes. Prop the phone up, stand 3 metres back and say which way the **E** points, in Tamil, Hindi, Kannada or English, or tap. It measures each eye, retests a weak eye with a pinhole, asks you to check a borderline eye again, checks reading vision, asks five safety questions and tells the family what to do next, in their language.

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
| Distance | 3 m by tape, 5 floor tiles of 60 cm, or arm spans. A short checklist asks for full screen brightness, no window or bright light behind the phone, and room lights on |
| Preview: camera distance guard | Optional. The front camera reads the eye gap and says Come closer / Step back / Stop (±15%). An estimate only: it never changes the score or blocks the test. Frames stay on the phone |
| Distance vision, each eye | Tumbling E in a thin square frame (crowding), logMAR steps 6/60 → 6/6, WHO rule (more than half right per line). If the screen cannot draw a finer line, a pass says "or better" |
| Hands-free from the mark | After Start, a countdown gives time to walk back to the mark. The second eye and the pinhole retest start when you say "start" ("wait" pauses, "skip" skips the pinhole), or by themselves when the countdown ends. Nobody walks back to the phone between eyes. A rising chime says the distance part is over. The red-green check (drawn for the mark) has its own walk-back screen and starts by voice or countdown |
| Borderline eye | A result at the pass line, decided by the last E, is never a plain pass. The result is amber and the family can tap "check this eye again" once |
| Pinhole retest | If an eye is weak: improves → glasses likely; doesn't → see a doctor |
| Reading vision | N-sizes at 40 cm, with a reading-glasses power to try by age |
| Safety questions | Sudden loss, curtain, pain, injury → "Go to an eye hospital today" |
| Extra checks | Colour plates, Amsler grid, line clock (astigmatism), red-green check (a short-sight hint) |
| Faint letters and near point | Preview, on the result screen under "More checks and tools". A contrast check (Pelli-Robson-like) and a near-point finder. Hints only: they never change the traffic light |
| Chart type | Picked on the cover-eye screen: Sloan letters (the clinic chart's letters, C D H K N O R S V Z) or the tumbling E (no reading needed). Both use the same sizes and frame. A letters line passes on 3 of 5 (10 letters, so luck passes a line 0.86% of the time, below the E's 1.56% at 4 of 5); the E keeps its borderline retest. Letters are gated in the simulated-patient eval (`eval/results/patients.md`). Pictures for ages 3 to 6 stay a preview, capped at amber (`docs/PREVIEW-CHARTS.md`) |
| See what they see | The result shows a bus board blurred to the person's sight next to a sharp one, and a colour-blind preview if the plates suggest it |
| Preview: prescription from a photo | Take or pick a photo of a printed glasses slip; it is read on the phone (no upload), you check every number in a form, and it is saved on the phone only. Typing it in works too. Shown on the result, with a hint if the slip is over a year old and an eye is below the pass line. Handwritten slips may not read |
| Estimated glasses card | A slip-style card (R/L × SPH, CYL, AXIS, ADD): SPH as a range from the line read, its sign from the red-green and near checks, astigmatism only as "possible", reading add by age. With a saved slip it asks if those glasses were worn, then shows the change. Never for a weak eye the pinhole did not help ("see a doctor"). Rough rule, unverified table: a screening estimate, not a prescription |
| Family result | Traffic light, what it means, where to go free, WhatsApp share, calendar re-check |
| History and follow-up | Each person's last 20 checks and a trend, on this phone only. After a referral the result screen asks "Did you go?", and the home screen asks again a day or more later. |
| Referral slip and clinic file | A printable A5 slip with a QR code of the share link. A FHIR R4 file the family can hand to a clinic: an export, not an integration, nothing is sent anywhere |
| Screener mode | A teacher or ASHA tests a class: the child points, the adult swipes or taps; fixed line, refer list, CSV |

## How the voice works
1. **Browser speech** (keyless): answers are matched against per-language word tables, including English loanwords ("லெஃப்ட்") and sound-alike keys (`web/src/answers.ts`).
2. **Sarvam speech-to-text**, when the server has `SARVAM_API_KEY` (`server/`).
3. **Own-voice matcher** (`web/src/voicekey.ts`, research module): built and evaluated offline (MFCC + DTW, the person says each word twice), but not yet wired into the app. It failed our own 90% kill rule, so it stays out until real-speaker tests (Round 3).
4. **Taps always work.** Unclear speech is asked again and never scored as wrong.
5. **Optional neural speech detector** (Silero VAD, `web/src/vad.ts`): off by default. Switched on with `?vad=silero` or the collapsed "Experimental" setting under the voice toggle (shown only when server speech is on). It only decides when a phrase starts and ends; any failure falls back to the normal detector.

A small badge on the test screens says which path is live (Sarvam, browser, off, or sample run). Phones that can vibrate give a short tick for an accepted answer, a double pulse for "didn't catch that" and a long buzz for a distance alert (not on iPhone).

The prompts are recorded Sarvam Bulbul clips in 4 languages (`web/public/audio/`), so phones without a Tamil or Kannada voice still speak.

## Evidence (synthetic so far)
- 10,000 virtual eyes per scenario through the real staircase, typical answers: 99.5% within 1 line. A 6/18-or-worse eye passes 0.11% of the time with no borderline rule, 0.09% with the borderline rule and one retest (CI gate: under 0.5%). With the retest: sensitivity 97.8%, specificity 96.0%; 8.9% of truly passing eyes are asked to check again. `eval/results/patients.md`
- Letters and pictures charts have simulated rows too, labelled preview, with no gates.
- Own-voice matcher, held-out takes at 10 dB noise: 75–93% correct, 0–2.5% wrong-confident. `eval/voicekey/RESULTS.md`
- 422 unit tests, 252 browser tests (iPhone Safari engine, Android phone, laptop), CI on every push.
- Agreement analysis for the real-people study: `npm run agreement -- results.csv` prints bias and Bland-Altman limits (example file `eval/agreement-example.csv`, synthetic numbers).
- Language text status: `docs/LANGUAGE-REVIEW.md`. No native speaker has reviewed Tamil, Hindi or Kannada yet.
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
Vite + TypeScript PWA (works offline after the first visit), Express server, Vercel. Face detection for the distance preview: MediaPipe Tasks Vision (`@mediapipe/tasks-vision`, `blaze_face_short_range`), loaded only when the button is pressed, with its wasm and model served from this site (the wasm is copied from `node_modules` at build time). On-device OCR for the prescription preview: tesseract.js (worker, core and English model self-hosted, loaded only when a photo is used). Optional neural speech detector: @ricky0123/vad-web with onnxruntime-web, self-hosted. About 17.7 MB (model and wasm), fetched only when the detector is switched on, and not precached by the service worker. Dependencies that touch the network: the browser's speech recogniser, and Sarvam (optional).

Screening only. Not a prescription.
