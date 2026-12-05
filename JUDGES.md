# Acuity: for judges (5 steps, about 5 minutes)

- **What it is:** a phone eye test you answer by voice. Stand 3 m back and say "up", "down", "left", "right" or "can't see".
- **Who it is for:** Indian families, school teachers and ASHA workers, in Tamil, Hindi, Kannada or English, on a cheap phone browser.
- **Why voice:** at 3 m you cannot tap the phone, and the E needs no reading, so people who cannot read can take it. Today a second person stands at the phone, or a second screen shows the chart.

Live app: **https://acuity-eye.vercel.app** (phone or laptop, Chrome or Safari). Demo video (2.5 min): **https://youtu.be/3kXXFuSmMLs**. No sign-in. Results stay on the phone. No server stores them. Screening only, not a diagnosis.

## What you are scoring → where to see it

| You are scoring | Where to see it | Time |
|----|--------------|--|
| Problem and reach | [Reach and problem](#reach-and-problem) below: 74 million Indians with vision impairment, 97.4% avoidable, and three channels to reach them | 1 min |
| Truly voice-first | Step 3: every answer is spoken from 3 m, and the next eye starts hands-free. Step 2 shows the Tamil voice | 2 min |
| Working build | Step 1 (no mic) on the live site, then step 3 on your own phone | 1.5 min |
| Own code and tests | Step 5: about 9,000 own lines, 554 unit tests, 273 browser tests, CI on every push | 1 min |
| Bharat fit | Step 2 (languages), [Bharat fit](#bharat-fit) below (cheap phone, offline, no key, cost) | 1 min |
| Evidence and honesty | [Evidence](#evidence-simulated-real-and-not-done-yet): three clear groups, with what is not done | 2 min |

<p>
<img src="docs/img/home.webp" width="22%" alt="Home screen">
<img src="docs/img/test-ta.webp" width="22%" alt="The test in Tamil">
<img src="docs/img/result-en.webp" width="22%" alt="Result for Amma">
</p>

*Home screen, the test in Tamil, and the result of the sample run. Captured from a local build with no Sarvam key, so the badge says "Voice: browser".*

## 1. Start here: watch a full check, no mic (60 to 90 s)

**Open** https://acuity-eye.vercel.app/?sample=1

**You should see:**
- A banner: *"Sample run: answers are scripted. Nothing is saved."*
- The tumbling E gets smaller. A caption shows each scripted answer, for example *Amma says: "left"*.
- An amber **result screen**: *"Distance vision is weak. Glasses will most likely help."*
  - Right eye **6/9**. Left eye **6/18**, *with pinhole: 6/9*. The pinhole helped, so glasses will probably fix it.
  - Reading **N8**, with reading glasses of about **+2.00** suggested for age 54, to try and then confirm at an eye test.
  - **See what Amma sees:** a bus board blurred to her measured sight, next to a sharp one labelled "With glasses". The idea comes from Peek Vision's sight simulator. I have not measured whether it makes families go.
  - An **estimated glasses card**, laid out like a printed slip. It shows an SPH range per eye and *possible* astigmatism (no axis, because the app does not measure it). It says *Estimate from a screening, not a prescription*.
  - Where to go for a free check, a WhatsApp share button and a calendar reminder.

![See what Amma sees: now, and with glasses](docs/img/sim.webp)

## 2. The same in Tamil, Hindi or Kannada (30 s)

**Open** https://acuity-eye.vercel.app/?sample=1&lang=ta (use `lang=hi` for Hindi, `lang=kn` for Kannada)

**You should see:** Tamil captions such as *இடது* (left) and *மேலே* (up), and the same result in Tamil. The app speaks recorded Tamil clips (Sarvam Bulbul, `web/public/audio/ta/`). The Tamil, Hindi and Kannada text is machine translation. No native speaker has reviewed it yet.

## 3. Do it yourself, by voice or tap (3 to 4 min)

**Open** https://acuity-eye.vercel.app and tap **Start eye check**.

1. **Details:** type a name and an age.
2. **Card size:** hold a bank or ID card against the screen. Drag until the box matches the card. This sets the true letter size.
3. **Distance:** stand 3 m away, or count 5 floor tiles of 60 cm. Put the phone at eye height.
4. **Test:** tap **Start**, walk back to the mark and cover one eye. Say **up**, **down**, **left**, **right** or **"can't see"**, or tap the arrows. Say **"no, left"** to correct the last answer.
5. **Safety questions:** five yes/no questions. A "yes" to any warning sign (sudden loss of sight, a curtain over your sight, a painful red eye, an eye injury) shows **"Go to an eye hospital today"**.

**You should see:** a traffic-light result with where to go and by when.

How voice behaves:
- If the app cannot hear you, it asks again. It never scores an unclear answer as wrong. After 2 tries it says a helper can tap the arrows.
- You never walk back to the phone. Say **"start"** from the mark to begin the second eye and the pinhole retest, **"wait"** to pause and **"skip"** to skip the pinhole. If you say nothing, each part starts when its countdown ends.
- You can answer a safety question while the app is still reading it. The mic stays open and the app ignores its own voice.
- On the live site, voice uses Sarvam speech-to-text (Saaras v4). Each short answer clip goes to Sarvam and is not stored. If Sarvam is busy, out of credit or over the daily cap, the app falls back to the browser's speech recogniser. In Chrome, that runs on Google's servers. Taps always work.

### Extra features (previews are marked in the app)

- **Camera distance guide (preview):** the front camera finds your face and says *Step back*, *Come closer* or *Stop, you're at about 3.0 m*. Frames stay on the phone. It works best within about 2 m. At 3 m, use the tape or tiles.
- **Glasses prescription from a photo (preview):** on-device text recognition (tesseract.js) fills in the numbers. You check them, then save. The slip stays on the phone and is never in the share link.
- **Result screen, real checks only:** under *More checks and tools*: a faint-letters contrast check, a near-point finder and a FHIR file for a clinic (an export, not an integration). These are hints and never change the traffic light. Also a printable A5 referral slip with a QR code, a trend from earlier checks and a *Did you go?* question after a referral.
- **Chart type:** Sloan letters give a full result and have their own simulated gates. The pictures chart (ages 3 to 6) is capped at amber and marked not validated (`docs/PREVIEW-CHARTS.md`). Neither has been tested on people.
- **Borderline eye:** an eye at the pass line, decided by the last E, is amber with *check this eye again* and one retest.
- **Brightness and glare checklist:** three text lines on the distance screen: screen brightness to full, no bright light behind the phone, room lights on.
- **Voice badge and haptics:** a badge shows which speech path is live (Sarvam, browser, off, or *Sample run*). On phones that can vibrate, an accepted answer gives a short tick and "didn't catch that" a double pulse. iPhone has no browser vibration.
- **Optional neural speech detector:** `?vad=silero`, off by default. About 17.2 MB loads only when you switch it on.

## 4. Screener mode for teachers and health workers (1 min)

**Do:** on the home page, tap **Teacher or health worker? Screen a group**. Name the group (for example *Class 5B*) and pick the pass line (6/9 for schools, 6/12 or 6/18 for adults).

**You should see:** each child points and you swipe the E the same way, or tap the arrow. The summary lists the children to refer first, and you can download a CSV.

## 5. Run it and check the code (about 1 min to read)

```bash
npm ci               # install the exact dependencies
npm run check        # TypeScript, 554 unit tests and the simulated-patient gate
npx playwright test  # 273 browser tests: iPhone (Safari engine), Android phone, laptop; speech stubbed
docker compose up    # server at http://localhost:3000, no API key needed
```

Repo: https://github.com/palani1492/acuity-eye. About 9,000 own lines (9,061 counted). `.env.example` is included. CI runs on every push (types, unit tests, simulated-patient gate, browser tests, Docker). Some browser tests skip on WebKit, because WebKit has no fake camera, mic or speech voices.

## Reach and problem

- **Need:** 74 million Indians have vision impairment (an extrapolation: the RAAB rate applied to the 2017 population). 97.4% of it is avoidable (cataract 48%, uncorrected refractive error 41.5%, adults 50+). 74.2% of adults 50+ have uncorrected near vision. Of 971 Indian school children given glasses, 29.8% were wearing them.
- **Three ways to reach people:**
  - 149 million Indians are aged 60+ (UNFPA and IIPS, India Ageing Report 2023): family members test them at home.
  - 24.8 crore school students (UDISE+ 2023-24): teachers use screener mode.
  - 10.29 lakh ASHA workers (MoHFW 2024): they screen in the community.
- **What the result does:** it says where to go and how soon, and gives a WhatsApp share, a calendar reminder and a referral slip.

## Bharat fit

| | |
|--|----------|
| Languages | Full: Tamil, Hindi, Kannada, English (30 recorded voice prompts each, plus answer words). Beta, with English screens and the phone's own voice: Telugu, Bengali, Marathi, Gujarati, Odia, Malayalam, Punjabi |
| Low-end phone | Any phone browser, no install, no sign-in. The E needs no reading |
| Offline | Works offline with taps; voice needs a network (after two failed voice calls the app switches to the browser's own recogniser, or tells you to use the buttons) |
| No key | `docker compose up` runs with no API key |
| Privacy | Health data stays on the phone unless you share it. Only voice answers reach the server, and it does not save them |
| Cost | Sarvam speech-to-text is about Rs 0.01 per answer (Rs 0.49 per minute, about 1.5 s per answer). A daily cap of 3,000 answers is about Rs 30 a day (`server/index.js`) |

## Evidence: simulated, real and not done yet

### Simulated (virtual patients and computer voices)

I ran 10,000 virtual eyes per scenario through the real staircase code. Results are in `eval/results/patients.md`.

| Scenario | Result |
|---|----------|
| Typical answers | 99.4% within 1 line of true acuity. A 6/18-or-worse eye passed **0.18%** of the time with no borderline rule and **0.09%** with one retest. The CI gate is under 0.5%, and the build fails above it. With the retest: sensitivity 97.8%, specificity 96.0% at 6/12. 9.2% of truly passing eyes are asked to check again |
| 5% of answers heard wrong | 99.3% within 1 line. Severe false pass 0.07% with no rule, 0.02% with the retest |
| A person who only guesses | Severe false pass 1.89% with no rule, 0.95% with the retest |
| Sloan letters chart | 100.0% within 1 line. Severe false pass 0.00% typical, 0.04% for a guesser. The model has no letter-legibility term, so only people can test that |
| Own-voice matcher (research module, not in the app) | Held-out takes, 10 dB noise, computer voices: 84.6% right overall (en 91.3%, kn 92.5%, te 80.0%, hi 77.5%, ta 75.0%), below my 90% bar. **0.4% wrong-confident** (worst: hi 2.5%). The app asks again for the rest. See `eval/voicekey/RESULTS.md` |

Letter size is checked in code: 6/6 at 3 m is 4.36 mm (`tests/optics.test.ts`), and the 6/60 E measures 43.6 mm on screen in a browser test (`e2e/accuracy.spec.ts`).

### Real (one speaker)

I ran a small real-speech check on the live site: 30 answer words through Sarvam, **one speaker**. Tamil 10/10, Hindi 10/10, English 9/10 (29 of 30). The miss was "can see" for "can't see", and the parser now handles it. The recordings are not in the repo. This is a first check, not a study. Kannada has not been checked with a real voice.

### Not done yet

- No study with real people. No clinician review. No native-speaker review of the text (machine translation; `docs/LANGUAGE-REVIEW.md`).
- The synthetic numbers test the procedure and the code, not real people.
- **Round 3 plan** (`docs/VALIDATION-PLAN.md`): 30 to 50 adults and children aged 8+ at one Chennai optometry clinic or vision centre, against a masked optometrist's chart. Targets set in advance: bias within ±0.05 logMAR, limits of agreement within ±0.2, refer sensitivity at least 85%, zero severe false passes. 10 people repeat the test for test-retest. 2 to 3 Android phones and 1 iPhone. Native speakers review the Tamil, Hindi and Kannada text. The analysis is ready: `npm run agreement -- eval/agreement-example.csv` prints bias and Bland-Altman limits on a synthetic example file.
- **Regulation:** screening only, not a prescription. Selling it in India would need a CDSCO licence and a clinical evidence file (my reading of the 2026 guidance, not legal advice: `docs/REGULATION.md`).
