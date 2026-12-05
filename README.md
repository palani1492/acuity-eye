# Acuity: a family eye test you talk to

**What:** a phone eye test you answer by voice, from 3 m away, in Tamil, Hindi, Kannada or English (or by tap).  
**For whom:** Indian families, school teachers and ASHA workers. 74 million Indians have vision impairment, and 97.4% of it is avoidable.  
**Try it now:** open https://acuity-eye.vercel.app/?sample=1 for a 60 to 90 second scripted run. No mic, no sign-in, nothing saved.  
**Demo video (2.5 min):** https://youtu.be/3kXXFuSmMLs

A phone eye test for Indian homes, built for **India Runs on Voice** (Scaler × Wispr Flow, Round 2, "Build for Bharat"). Prop the phone up, stand 3 metres back and say which way the **E** points, in Tamil, Hindi, Kannada or English, or tap. It measures each eye, retests a weak eye through a pinhole, checks reading vision and asks five safety questions. Then it tells the family what to do next, and by when, in their language.

**Live:** https://acuity-eye.vercel.app · **Video:** https://youtu.be/3kXXFuSmMLs · **No mic? Watch a scripted run:** https://acuity-eye.vercel.app/?sample=1 · **Judges, 5 minutes:** [JUDGES.md](JUDGES.md) · **Deck:** [docs/Acuity-deck.pdf](docs/Acuity-deck.pdf) · **Run locally:** `docker compose up`, no keys

<p>
<img src="docs/img/home.webp" width="23%" alt="Home screen: Check your family's eyes at home in 4 minutes">
<img src="docs/img/test-ta.webp" width="23%" alt="The test in Tamil, with the caption Amma says: down">
<img src="docs/img/result-en.webp" width="23%" alt="Result for Amma: amber, right eye 6/9, left eye 6/18, with pinhole 6/9, and an estimated glasses card">
</p>
<p><img src="docs/img/sim.webp" width="71%" alt="See what Amma sees: a bus board blurred to her measured sight, next to the view with glasses"></p>

*Home screen, the test in Tamil, the result, and "See what Amma sees". Captured from a local build with no Sarvam key, so the badge shows "Voice: browser". The test and the result come from the sample run (`/?sample=1`).*

## At a glance
| | |
|---|---|
| Problem | 74 million Indians have vision impairment, and 97.4% of it is avoidable, mostly with glasses (uncorrected refractive error 41.5%) or cataract surgery (48%). 74.2% of adults aged 50+ had uncorrected near vision (RAAB 2015 to 2019, [Vashist 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9302795)). Of 971 Indian school children who had been given glasses, only 29.8% were wearing them ([Gajiwala 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8302287)) |
| Why voice | A distance test puts you 3 m from the phone, so you cannot tap it. Today a second person has to stand at the phone, or a second screen shows the chart while the phone works as a remote. With voice you can test yourself, in your own language, even if you cannot read: the E needs no letters |
| Languages | Tamil, Hindi, Kannada, English: full screens, 30 recorded voice prompts each (Sarvam Bulbul) and answer words, with loanwords like "லெஃப்ட்". The Tamil, Hindi and Kannada text is machine translation, not yet reviewed by a native speaker. 7 more languages are in the picker as beta (Telugu, Bengali, Marathi, Gujarati, Odia, Malayalam, Punjabi): their screens are in English and they use the phone's own voice. Only Telugu has answer words, and they are not measured |
| Works on | Any phone browser, no install, no sign-in. Works offline with taps; voice needs a network (two failed voice calls in a row switch to browser speech, or show "use the arrows"). No key needed (`docker compose up`). Results stay on the phone unless you share them. Only voice answers reach the server, and it does not save them |
| Safety | 6/12 pass line in **each** eye (WHO 2023). Five safety questions: a yes to any of the four warning signs means "Go to an eye hospital today". A borderline eye is never a plain pass. A weak eye that the pinhole does not help goes to a doctor, never "glasses". No result text says "normal" or "fine" (test: `tests/no-reassurance.test.ts`) |
| Follow-through | Every result says **when**: today for a warning sign, within a week for red, within a month for amber. It adds a calendar reminder, a printable referral slip and a "Did you go?" question later. In a Hyderabad school trial, messages to parents alone did not raise glasses wear (53.6% vs 52.9%, [PMC7700898](https://pmc.ncbi.nlm.nih.gov/articles/PMC7700898)) |
| Measured (simulated) | 10,000 virtual eyes per scenario through the real test code: 99.4% within 1 line. A truly 6/18-or-worse eye passes 0.09% of the time (CI gate: under 0.5%). Sensitivity 97.8%, specificity 96.0% ([eval/results/patients.md](eval/results/patients.md)) |
| Not done yet | No study with real people yet. It is planned for Round 3 against an optometrist's chart, with targets set in advance ([docs/VALIDATION-PLAN.md](docs/VALIDATION-PLAN.md)). Voice: one real speaker so far, 30 words through Sarvam on the live site (Tamil 10/10, Hindi 10/10, English 9/10; Kannada not yet). That is a small first check, not a study. No clinician or native-speaker review of the text yet ([docs/LANGUAGE-REVIEW.md](docs/LANGUAGE-REVIEW.md)). Regulation: CDSCO's 2026 Medical Device Software guidance puts screening software in scope, so selling it would need a licence and a clinical evidence file (my reading, not legal advice; [docs/REGULATION.md](docs/REGULATION.md)) |
| Engineering | 554 unit tests, 273 browser tests (iPhone Safari engine, Android phone, laptop), CI on every push (types, unit tests, simulated-patient gate, browser tests, Docker) |

## How others check eyes today
| | Who answers | Distance | Tests | Runs on |
|---|---|---|---|---|
| Easee (Netherlands) | You, on the phone as a remote for a computer screen ([Wisse 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC6874802/)) | 3 m or 1.5 m | Distance, refraction | Computer and phone, web; Dutch, English, German |
| WHOeyes | Examiner-assisted in its study, answers by pointing ([Wu 2024](https://ira.lib.polyu.edu.hk/bitstream/10397/107489/1/Wu_Real-world_Application_Smartphone-based.pdf)) | 2 m | Distance, near | iOS, Android app |
| Lenskart home check | You print a chart and read it ([page](https://www.lenskart.com/eye-checkup-procedure.html)) | 3 m | Distance | Paper |
| **Acuity** | **You, by voice in 4 Indian languages, or by tap** | **3 m, as WHO recommends** | **Distance, pinhole, near, safety questions** | **Any browser** |

The only voice-answered acuity tests I found are research systems in Greek ([PMC9691125](https://pmc.ncbi.nlm.nih.gov/articles/PMC9691125/)) and Singapore English ([MDPI 2026](https://www.mdpi.com/2075-1729/16/2/357)). I found none in an Indian language. A 2025 review found clear clinical validation for only 5 of 44 acuity apps ([PMC12700333](https://pmc.ncbi.nlm.nih.gov/articles/PMC12700333/)), so I publish my simulation gates and the Round 3 plan.

## What it does (full list)
| Step | How |
|---|---|
| Screen size | Hold a bank or Aadhaar card to the screen and match the box |
| Distance | 3 m by tape, 5 floor tiles of 60 cm, or arm spans. A short checklist asks for full screen brightness, no window or bright light behind the phone, and room lights on |
| Preview: camera distance guard | Optional. The front camera reads the eye gap and says Come closer / Step back / Stop (±15%). An estimate only: it never changes the score or blocks the test. Frames stay on the phone |
| Distance vision, each eye | Tumbling E in a thin square frame (crowding), logMAR steps 6/60 → 6/6, WHO rule (more than half right per line). If the screen cannot draw a finer line, a pass says "or better" |
| Hands-free from the mark | After Start, a countdown gives time to walk back to the mark. The second eye and the pinhole retest start when you say "start" ("wait" pauses, "skip" skips the pinhole), or by themselves when the countdown ends. Nobody walks back to the phone between eyes. A rising chime says the distance part is over. The red-green check (drawn for the mark) has its own walk-back screen and starts by voice or countdown |
| Borderline eye | A result at the pass line, decided by the last E, is never a plain pass. The result is amber and the family can tap "check this eye again" once |
| Pinhole retest | If an eye is weak: better → glasses likely; not better → see a doctor |
| Reading vision | N-sizes at 40 cm, with a reading-glasses power to try by age |
| Safety questions | Five yes/no questions. Sudden loss, a curtain over sight, pain or an injury → "Go to an eye hospital today". Diabetes → a note to get a retina check every year |
| Extra checks | Colour plates, Amsler grid, line clock (astigmatism), red-green check (a short-sight hint) |
| Faint letters and near point | Preview, on the result screen under "More checks and tools". A contrast check (Pelli-Robson-like) and a near-point finder. Hints only: they never change the traffic light |
| Chart type | Picked on the cover-eye screen: Sloan letters (the clinic chart's letters, C D H K N O R S V Z) or the tumbling E (no reading needed). Both use the same sizes and frame. A letters line passes on 3 of 5 (10 letters, so luck passes a line 0.86% of the time, below the home E's 10.4% at 3 of 5 and the screener's 1.56% at 4 of 5). The E keeps its borderline retest. Letters are gated in the simulated-patient eval (`eval/results/patients.md`). Pictures for ages 3 to 6 stay a preview, capped at amber (`docs/PREVIEW-CHARTS.md`) |
| See what they see | The result shows a bus board blurred to the person's sight next to a sharp one, and a colour-blind preview if the plates suggest it |
| Preview: prescription from a photo | Take or pick a photo of a printed glasses slip. It is read on the phone (no upload), you check every number in a form, and it is saved on the phone only. Typing it in works too. Shown on the result, with a hint if the slip is over a year old and an eye is below the pass line. Handwritten slips may not read |
| Estimated glasses card | A slip-style card (R/L × SPH, CYL, AXIS, ADD): SPH as a range from the line read, its sign from the red-green and near checks, astigmatism only as "possible", reading add by age. With a saved slip it asks if those glasses were worn, then shows the change. Never shown for a weak eye the pinhole did not help ("see a doctor"). A rough rule from an unverified table: a screening estimate, not a prescription |
| Family result | Traffic light, what it means, where to go free, WhatsApp share, calendar re-check |
| History and follow-up | Each person's last 20 checks and a trend, on this phone only. After a referral the result screen asks "Did you go?", and the home screen asks again a day or more later |
| People on this phone | Edit a name or age, or delete a person and all their checks (asks once, in the page). Linked under the name pills and from each result |
| Send to eye doctor | One tap sends the clinic a WhatsApp summary in their notation: Snellen and logMAR per eye, pinhole change, near N-size at 40 cm, warning signs, extra checks marked as hints. English, sent only when the family taps |
| Referral slip and clinic file | A printable A5 slip with a QR code of the share link. A FHIR R4 file the family can hand to a clinic: an export, not an integration. Nothing is sent anywhere |
| Screener mode | A teacher or ASHA tests a class: the child points, the adult swipes or taps. Fixed pass line, refer list, CSV |

## Each step follows a published method
| Step | Method | Source |
|---|---|---|
| Pass line | 6/12 or better in each eye; refer if worse in either eye | WHO Vision and Eye Screening Implementation Handbook, 2023 ([WHO](https://www.who.int/publications/i/item/9789240082458)) |
| Distance | 3 m ("WHO recommends a distance of 3 metres") | WHO handbook, 2023 |
| Passing a line | More than half of the optotypes right (home E: 3 of 5; screener E: 4 of 5; letters: 3 of 5) | WHO handbook, 2023 |
| Optotype and sizes | Tumbling E or Sloan letters, limb = 1/5 of the height, logMAR steps 6/60 → 6/6, single optotype with crowding bars | ETDRS construction, [ISO 8596](https://www.iso.org/standard/69042.html); crowding bars as in Peek ([JAMA 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC5321502)) |
| One eye at a time | Cover the other eye. The app asks for the palm with no pressure; the cited sources use an occluder. Orientations change between eyes | WHO handbook; [Community Eye Health 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5646579) (school screening in India) |
| Screen size | Match a bank or Aadhaar card (85.6 mm, ISO/IEC 7810) | Card match as in [FrACT10](https://michaelbach.de/2022/03/02/fract10-update.html); Peek uses a ruler |
| Reading vision | N-sizes at 40 cm, pass N6 (N8 allowed) | WHO handbook, 2023 |
| Referral path | Vision centre / PHC / CHC with free glasses for school children and presbyopia | MoHFW primary eye care guidelines ([PDF](https://aam.mohfw.gov.in/download/document/Operational_Guidelines_for_Primary_Eye_Care_at_HWCs.pdf)) |
| Analysis for Round 3 | Bland-Altman bias and 95% limits against the clinic chart; sensitivity and specificity for refer | Peek and WHOeyes validation papers; `npm run agreement` |

My own rules, with no published source cited here: the pinhole retest, the borderline retest and the five safety questions. They are written in [docs/SAFETY.md](docs/SAFETY.md).

## How the voice works
1. **Sarvam speech-to-text** (Saaras v4). The live site uses it. It runs when the server has `SARVAM_API_KEY` (`server/`). Each short answer clip goes to Sarvam. The app does not store it.
2. **Browser speech** is the fallback. The app uses it when the server has no key, or when Sarvam fails or reaches the daily cap. In Chrome it runs on Google's servers.
3. Both paths go through the same per-language word tables. The tables include English loanwords ("லெஃப்ட்") and sound-alike keys (`web/src/answers.ts`).
4. **Taps always work.** The app asks again when it cannot understand an answer. It never scores an unclear answer as wrong.
5. **Optional neural speech detector** (Silero VAD, `web/src/vad.ts`). It is off by default. To switch it on, add `?vad=silero` or open the "Experimental" setting under the voice toggle (shown only when server speech is on). It only finds where a phrase starts and ends. If it fails, the app uses the normal detector.
6. **Own-voice matcher** (`web/src/voicekey.ts`) is a research module and is not in the app. The person says each word twice, and the matcher compares new answers to those takes (MFCC + DTW). It got 84.6% right at 10 dB noise, below my 90% bar, so it stays out until real-speaker tests in Round 3.

A small badge on the test screens shows which path is live (Sarvam, browser, off, or sample run). Phones that can vibrate give a short tick for an accepted answer, a double pulse for "didn't catch that" and a long buzz for a distance alert (not on iPhone).

The prompts are recorded Sarvam Bulbul clips in 4 languages (`web/public/audio/`), so phones without a Tamil or Kannada voice still speak.

## Evidence (mostly synthetic)
- Real speech, 30 Nov: one speaker said each answer word twice per language on the live site (`#/speech-test`, Sarvam Saaras, scored by the app's own parser). Tamil 10/10, Hindi 10/10, English 9/10. The miss: "can't see" came back as "Can see." with the t dropped. A whole reply of "can see" now counts as can't see, which can only lower a score (`tests/answers.test.ts`). Kannada not yet tested. n = 1 speaker. The recordings are not in the repo.
- 10,000 virtual eyes per scenario through the real staircase, typical answers: 99.4% within 1 line. A 6/18-or-worse eye passes 0.18% of the time with no borderline rule, 0.09% with the borderline rule and one retest (CI gate: under 0.5%). With the retest: sensitivity 97.8%, specificity 96.0%, and 9.2% of truly passing eyes are asked to check again. With 5% of answers misheard: 99.3% within 1 line, 0.02% severe false pass. A person who only guesses: 0.95% severe false pass. `eval/results/patients.md`
- Letters and pictures charts have simulated rows too, labelled preview, with no gates.
- Own-voice matcher, held-out takes at 10 dB noise, computer voices: 75% to 93% correct, 0% to 2.5% wrong-confident. `eval/voicekey/RESULTS.md`
- 554 unit tests, 273 browser tests (iPhone Safari engine, Android phone, laptop), CI on every push.
- Agreement analysis for the real-people study: `npm run agreement -- results.csv` prints bias and Bland-Altman limits (example file `eval/agreement-example.csv`, synthetic numbers).
- Language text status: `docs/LANGUAGE-REVIEW.md`. No native speaker has reviewed Tamil, Hindi or Kannada yet.
- The real-people check is planned for Round 3: [docs/VALIDATION-PLAN.md](docs/VALIDATION-PLAN.md). Safety rules: [docs/SAFETY.md](docs/SAFETY.md).

## Run
You need Node.js and npm. Docker is optional.

```bash
npm ci               # install the exact dependencies
npm run dev          # start the app at http://localhost:5173
npm run check        # run TypeScript, the unit tests and the simulated-patient gate
npx playwright test  # run the browser tests (speech is stubbed)
docker compose up    # start the server at http://localhost:3000 (no key needed)
```

Server speech-to-text is optional. To use it, put `SARVAM_API_KEY` in `.env`. `RATE_PER_DAY` (alias `DAILY_STT_CAP`) sets the maximum number of calls per day for everyone (default 3000). `RATE_PER_HOUR` sets the per-IP hourly limit (default 300): raise it for a hall or school, where everyone shares one IP behind a NAT. `ALLOWED_ORIGINS` (comma separated) lists extra browser origins allowed to call `/api`; the app's own host and localhost are always allowed, other sites get 403. The Vercel function (`api/index.js`) runs the same Express app, so it uses the same settings.

## Stack
Vite + TypeScript PWA (works offline with taps; voice needs a network), Express server, Vercel. Face detection for the distance preview: MediaPipe Tasks Vision (`@mediapipe/tasks-vision`, `blaze_face_short_range`), loaded only when the button is pressed, with its wasm and model served from this site (the wasm is copied from `node_modules` at build time). On-device OCR for the prescription preview: tesseract.js (worker, core and English model self-hosted, loaded only when a photo is used). Optional neural speech detector: @ricky0123/vad-web with onnxruntime-web, self-hosted. It is about 17.2 MB (model and wasm), fetched only when the detector is switched on, and not precached by the service worker. Network calls: Sarvam speech-to-text (on the live site), the browser's speech recogniser (fallback), and a WhatsApp share link when the family taps it.

Screening only. Not a prescription.
