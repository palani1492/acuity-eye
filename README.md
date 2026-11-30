# Acuity: a family eye test you talk to

A phone eye test for Indian homes, built for **India Runs on Voice** (Scaler × Wispr Flow, Round 2, "Build for Bharat"). Prop the phone up, stand 3 metres back and say which way the **E** points, in Tamil, Hindi, Kannada or English, or tap. It measures each eye, retests a weak eye with a pinhole, asks you to check a borderline eye again, checks reading vision, asks five safety questions and tells the family what to do next, and when, in their language.

**Live:** https://acuity-eye.vercel.app · **No mic? Watch a scripted run:** https://acuity-eye.vercel.app/?sample=1 · **Judges, 5 minutes:** [JUDGES.md](JUDGES.md) ([PDF](docs/JUDGES.pdf)) · **Deck:** [docs/Acuity-deck.pdf](docs/Acuity-deck.pdf) · **Run locally:** `docker compose up`, no keys

## At a glance
| | |
|---|---|
| Problem | 74 million Indians have vision impairment and 97% of it is avoidable, mostly with glasses or cataract surgery. 74% of people aged 50+ had uncorrected near vision (RAAB 2015–19, [Vashist 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9302795)). Of 971 Indian school children who had been given glasses, only 29.8% were wearing them ([Gajiwala 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8302287)) |
| Why voice | You stand 3 m from the phone, so you cannot tap it. Today someone else has to stand at the chart and check you: a health worker swipes for you in Peek Acuity, and Lenskart's home test needs a second person. With voice you test yourself, in your own language, even if you cannot read: the E needs no letters |
| Languages | Tamil, Hindi, Kannada, English: recorded prompts (Sarvam Bulbul) and answer words in each, loanwords like "லெஃப்ட்" included |
| Works on | Any phone browser, no install, no sign-in. Offline after the first visit. Taps always work if voice fails. No key needed (`docker compose up`). Results stay on the phone unless you share them; only optional voice answers reach the server, and it does not save them |
| Safety | 6/12 pass line in **each** eye (WHO 2023). Urgent symptoms → "eye hospital today". A borderline eye is never a plain pass. A weak eye that the pinhole does not help → doctor, never "glasses". No result text says "normal" or "fine" (test: `tests/no-reassurance.test.ts`) |
| Follow-through | Every result says **when**: today, within 2 days, or within a month, with a calendar reminder, a printable referral slip and "Did you go?" afterwards. In a Hyderabad school trial, messages to parents alone did not raise glasses wear (53.6% vs 52.9%, [PMC7700898](https://pmc.ncbi.nlm.nih.gov/articles/PMC7700898)) |
| Measured (simulated) | 10,000 virtual eyes per scenario through the real test: 99.5% within 1 line; a truly 6/18-or-worse eye passes 0.09% of the time (CI gate: under 0.5%); sensitivity 97.8%, specificity 96.0% ([eval/results/patients.md](eval/results/patients.md)) |
| Not done yet | No study on real people yet: planned for Round 3 against an optometrist's chart, with targets ([docs/VALIDATION-PLAN.md](docs/VALIDATION-PLAN.md)). Voice: one real speaker so far, 30 words through Sarvam on the live site (Tamil 10/10, Hindi 10/10, English 9/10; Kannada not yet), so a small first check, not a study. No clinician or native-speaker review of the text yet ([docs/LANGUAGE-REVIEW.md](docs/LANGUAGE-REVIEW.md)). Regulation: CDSCO's 2026 Medical Device Software guidance puts screening software in scope, so selling it would need a licence and a clinical evidence file (our reading, not legal advice; [docs/REGULATION.md](docs/REGULATION.md)) |
| Engineering | 445 unit tests, 267 browser tests (iPhone Safari engine, Android phone, laptop), CI on every push (types, unit, simulated-patient gate, browser tests, Docker) |

## How others check eyes today
| | Who answers | Distance | Tests | Runs on |
|---|---|---|---|---|
| Peek Acuity, standalone app | The patient points, a tester swipes ([JAMA 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC5321502)) | 2 m | Distance only ([Peek India brochure, Jul 2026](https://peekvision.org/wp-content/uploads/2026/07/Peek_India_brochure_July2026.pdf)) | Android app |
| WHOeyes | Examiner-assisted in its study, answers by pointing ([Wu 2024](https://ira.lib.polyu.edu.hk/bitstream/10397/107489/1/Wu_Real-world_Application_Smartphone-based.pdf)) | 2 m | Distance, near | iOS, Android app |
| Lenskart home check | Print a chart, read aloud to a second person ([page](https://www.lenskart.com/eye-checkup-procedure.html)) | 3 m | Distance | Paper |
| **Acuity** | **You, by voice, in 4 Indian languages** | **3 m, as WHO recommends** | **Distance, pinhole, near, safety questions** | **Any browser** |

The only voice-answered acuity tests we found are research systems in Greek ([PMC9691125](https://pmc.ncbi.nlm.nih.gov/articles/PMC9691125/)) and Singapore English ([MDPI 2026](https://www.mdpi.com/2075-1729/16/2/357)). We found none in an Indian language. A 2025 review found clear clinical validation for only 5 of 44 acuity apps ([PMC12700333](https://pmc.ncbi.nlm.nih.gov/articles/PMC12700333/)), which is why we publish our simulation gates and the Round 3 plan.

## What it does (full list)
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
| People on this phone | Edit a name or age, or delete a person and all their checks (asks once, in the page). Linked under the name pills and from each result |
| Send to eye doctor | One tap sends the clinic a WhatsApp summary in their notation: Snellen and logMAR per eye, pinhole change, near N-size at 40 cm, warning signs, extra checks marked as hints. English, sent only when the family taps |
| Referral slip and clinic file | A printable A5 slip with a QR code of the share link. A FHIR R4 file the family can hand to a clinic: an export, not an integration, nothing is sent anywhere |
| Screener mode | A teacher or ASHA tests a class: the child points, the adult swipes or taps; fixed line, refer list, CSV |

## Each step follows a published method
| Step | Method | Source |
|---|---|---|
| Pass line | 6/12 or better in each eye; refer if worse in either eye | WHO Vision and Eye Screening Implementation Handbook, 2023 ([WHO](https://www.who.int/publications/i/item/9789240082458)) |
| Distance | 3 m ("WHO recommends a distance of 3 metres") | WHO handbook, 2023 |
| Passing a line | More than half of the optotypes right (E: 4 of 5; letters: 3 of 5) | WHO handbook, 2023 |
| Optotype and sizes | Tumbling E or Sloan letters, limb = 1/5 of the height, logMAR steps 6/60 → 6/6, single optotype with crowding bars | ETDRS construction, [ISO 8596](https://www.iso.org/standard/69042.html); crowding bars as in Peek ([JAMA 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC5321502)) |
| One eye at a time | Cover with the palm, no pressure, no gap; orientations change between eyes | WHO handbook; [Community Eye Health 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5646579) |
| Screen size | Match a bank or Aadhaar card (85.6 mm, ISO/IEC 7810) | Card match as in [FrACT10](https://michaelbach.de/2022/03/02/fract10-update.html); Peek uses a ruler |
| Pinhole retest | Better with the pinhole → refractive error (glasses); not better → see a doctor | [Community Eye Health](https://pmc.ncbi.nlm.nih.gov/articles/PMC5646579) practice |
| Reading vision | N-sizes at 40 cm, pass N6 (N8 allowed) | WHO handbook, 2023 |
| Referral path | Vision centre / PHC / CHC with free glasses for school children and presbyopia | MoHFW primary eye care guidelines ([PDF](https://aam.mohfw.gov.in/download/document/Operational_Guidelines_for_Primary_Eye_Care_at_HWCs.pdf)) |
| Analysis for Round 3 | Bland-Altman bias and 95% limits against the clinic chart; sensitivity and specificity for refer | Peek and WHOeyes validation papers; `npm run agreement` |

## How the voice works
1. **Browser speech** (keyless): answers are matched against per-language word tables, including English loanwords ("லெஃப்ட்") and sound-alike keys (`web/src/answers.ts`).
2. **Sarvam speech-to-text**, when the server has `SARVAM_API_KEY` (`server/`).
3. **Own-voice matcher** (`web/src/voicekey.ts`, research module): built and evaluated offline (MFCC + DTW, the person says each word twice), but not yet wired into the app. It failed our own 90% kill rule, so it stays out until real-speaker tests (Round 3).
4. **Taps always work.** Unclear speech is asked again and never scored as wrong.
5. **Optional neural speech detector** (Silero VAD, `web/src/vad.ts`): off by default. Switched on with `?vad=silero` or the collapsed "Experimental" setting under the voice toggle (shown only when server speech is on). It only decides when a phrase starts and ends; any failure falls back to the normal detector.

A small badge on the test screens says which path is live (Sarvam, browser, off, or sample run). Phones that can vibrate give a short tick for an accepted answer, a double pulse for "didn't catch that" and a long buzz for a distance alert (not on iPhone).

The prompts are recorded Sarvam Bulbul clips in 4 languages (`web/public/audio/`), so phones without a Tamil or Kannada voice still speak.

## Evidence (mostly synthetic)
- Real speech, 30 Nov: one speaker said each answer word twice per language on the live site (`#/speech-test`, Sarvam Saaras, scored by the app's own parser). Tamil 10/10, Hindi 10/10, English 9/10. The miss: "can't see" came back as "Can see." (dropped t); a whole reply of "can see" now counts as can't see, which can only lower a score. Kannada not yet tested. n = 1 speaker.
- 10,000 virtual eyes per scenario through the real staircase, typical answers: 99.5% within 1 line. A 6/18-or-worse eye passes 0.11% of the time with no borderline rule, 0.09% with the borderline rule and one retest (CI gate: under 0.5%). With the retest: sensitivity 97.8%, specificity 96.0%; 8.9% of truly passing eyes are asked to check again. `eval/results/patients.md`
- Letters and pictures charts have simulated rows too, labelled preview, with no gates.
- Own-voice matcher, held-out takes at 10 dB noise: 75–93% correct, 0–2.5% wrong-confident. `eval/voicekey/RESULTS.md`
- 448 unit tests, 273 browser tests (iPhone Safari engine, Android phone, laptop), CI on every push.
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
