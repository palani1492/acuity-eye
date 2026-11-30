# For judges: 5 steps, about 5 minutes

Live app: **https://acuity-eye.vercel.app** (phone or laptop, Chrome or Safari). No sign-in. Results stay on the phone. No server stores them.

Demo video: YOUTUBE_LINK

Acuity is a voice-first eye check. The family says "up", "down", "left", "right" or "can't see" in their own language. The result is a traffic light, with a free place to go next. It is a screening tool, not a diagnosis.

**Start with step 1. It needs no mic and no setup.**

<p>
<img src="docs/img/home.webp" width="30%" alt="Home screen">
<img src="docs/img/test-ta.webp" width="30%" alt="The test in Tamil">
<img src="docs/img/result-en.webp" width="30%" alt="Result for Amma">
</p>

*Home screen, the test in Tamil, and the result of the sample run. Captured from a local build with no Sarvam key, so the badge says "Voice: browser".*

## 1. Start here: watch a full check, no mic needed (60 to 90 s)

Open **https://acuity-eye.vercel.app/?sample=1**

You should see:
- A banner: *"Sample run: answers are scripted. Nothing is saved."*
- The tumbling E gets smaller. A caption shows each scripted answer, for example *Amma says: "left"*.
- The run ends on the **result screen**, amber: *"Distance vision is weak. Glasses will most likely help."*
  - Right eye **6/9**. Left eye **6/18**, *with pinhole: 6/9*. The pinhole improved the left eye, so glasses will probably fix it.
  - Reading: **N8**, so small print is hard. For age 54 it suggests reading glasses of about **+2.00**. The family should try them, then confirm at an eye test.
  - **See what Amma sees:** a bus board and shop sign blurred to her measured sight, next to a sharp version labelled "With glasses". The idea comes from Peek Vision's sight simulator. It gives the family a reason to go. I have not measured whether it does.
  - Each eye also shows 20/x and logMAR for doctors, for example *20/60 · logMAR 0.48*.
  - **Estimated glasses card**, laid out like a printed slip (R/L × SPH, CYL, AXIS, ADD). It shows an SPH range per eye, *possible* astigmatism from the line clock (no axis, because the app does not measure it) and the reading add. If an old slip is saved, the card asks whether those glasses were worn and shows the change. It says *Estimate from a screening, not a prescription*.
  - Where to go for a free check, a WhatsApp share button and a calendar reminder.
  - *"Screening only. Not a prescription."*

![See what Amma sees: now, and with glasses](docs/img/sim.webp)

## 2. The same in Tamil

Open **https://acuity-eye.vercel.app/?sample=1&lang=ta**

The app speaks recorded Tamil (Sarvam Bulbul clips in `web/public/audio/ta/`). Captions show Tamil answer words such as *இடது* (left) and *மேலே* (up). For Hindi, use `&lang=hi`. For Kannada, use `&lang=kn`. The Tamil, Hindi and Kannada text is machine translation. No native speaker has reviewed it yet.

## 3. Do it yourself, by voice or by tap

1. On the home page, tap **Start eye check**. Type a name and an age.
2. **Card size:** hold a bank or ID card against the screen. Drag until the box matches the card. This sets the true letter size.
3. **Distance:** stand 3 m away, or count 5 floor tiles of 60 cm. Put the phone at eye height.
4. Tap **Start**. Walk back to the mark while the countdown runs (say **"start"** to skip it). Cover one eye. Say **up**, **down**, **left**, **right** or **"can't see"**, or tap the arrows.
   - If the app cannot hear you, it asks again. It never scores an unclear answer as wrong. After 2 tries it says a helper can tap the arrows.
   - **No walking back:** say **"start"** from the mark to begin the second eye and the pinhole retest. Say **"wait"** to pause and **"skip"** to skip the pinhole. If you say nothing, each part starts when its countdown ends. The red-green extra check works the same way, from the mark.
   - Say **"no, left"** to correct your last answer.
5. Answer the 5 yes/no safety questions. You can answer while the app is still reading a question. The mic stays open and the app ignores its own voice. A "yes" to any of the four warning signs (sudden loss of sight, a curtain over your sight, a painful red eye, an eye injury) shows **"Go to an eye hospital today"**. A "yes" to diabetes adds a note to get a retina check every year.

On the live site, voice uses Sarvam speech-to-text (Saaras v4). The app sends each short answer clip to Sarvam and does not store it. If Sarvam is busy, out of credit or over the daily cap, the app falls back to the browser's speech recogniser. In Chrome, that recogniser runs on Google's servers. Taps always work.

### Extra features (previews are marked as such in the app)

- **Brightness and glare checklist:** the distance screen shows three lines before you start: screen brightness to full, no window or bright light behind the phone, room lights on. Text only.
- **Voice badge and haptics:** a small badge shows which speech path is live (Sarvam, browser, off, or *Sample run*). On a phone that can vibrate, an accepted answer gives a short tick, "didn't catch that" gives a double pulse and a distance alert gives a long buzz. iPhone has no vibration in the browser, so nothing happens there.
- **Camera distance guide:** on the distance screen, tap *Check my distance with the camera (preview)*. The front camera finds your face and says *Step back*, *Come closer* or *Stop, you're at about 3.0 m*. Frames stay on the phone (the MediaPipe face detector is served from this site). It works best within about 2 m. At 3 m, use the tape or the tiles.
- **Glasses prescription from a photo:** on the details screen, or under *More checks and tools* on the result screen, tap *Add glasses prescription from a photo (preview)*. On-device text recognition (tesseract.js) fills in the right and left eye numbers. Check the numbers, then save. The slip stays on the phone and is never in the share link. The result then shows *Glasses on file*.
- **Result screen extras (real checks, not the sample run):** the *More checks and tools* section holds the faint-letters contrast check (Pelli-Robson-like), the near-point finder and a FHIR file for a clinic (an export, not an integration). The two checks are hints and never change the traffic light. Outside that section you find a printable A5 referral slip with a QR code of the share link, the person's trend from earlier checks and, after a referral, a *Did you go?* question. The home screen asks it again when the app opens a day or more later. All of it stays on the phone.
- **Letters and pictures charts:** on the home screen, open *Chart type*. Sloan letters give a full result and have their own simulated-patient gates. The pictures chart (ages 3 to 6) is capped at amber and marked not validated (`docs/PREVIEW-CHARTS.md`). Neither has been tested on people. The sample run always uses the E.
- **Optional neural speech detector:** add `?vad=silero`, or open the collapsed *Experimental* setting under the voice toggle (shown only when server speech is on). It is off by default. About 17.2 MB of model and wasm loads only when you switch it on. The service worker does not precache it.
- **Borderline eye:** if an eye's result is at the pass line and the last E decided it, the result is amber with *check this eye again* and one retest. The sample run never lands on this.

## 4. Screener mode (teacher or health worker)

On the home page, tap **Teacher or health worker? Screen a group**. Name the group (for example *Class 5B*). Pick the pass line (6/9 for schools, 6/12 or 6/18 for adults). Then test each child. The child points, and you swipe the E the same way (as in Peek Acuity) or tap the arrow. The summary lists the children to refer first. You can download a CSV.

## 5. Run it and check the evidence yourself

```bash
npm ci               # install the exact dependencies
npm run check        # TypeScript, 554 unit tests and the simulated-patient gate
npx playwright test  # 273 browser tests on iPhone (Safari engine), Android phone and laptop, speech stubbed
docker compose up    # start the server at http://localhost:3000 (no API key needed)
```

Some browser tests skip on WebKit, because WebKit has no fake camera, mic or speech voices. The layout checks run on laptop only.

| Evidence | Result | Where |
|---|---|---|
| Simulated patients: 10,000 virtual eyes per scenario through the real staircase | 99.5% within 1 line of true acuity. **A 6/18-or-worse eye passed 0.11% of the time** with no borderline rule and 0.09% with the borderline rule and one retest (gate: under 0.5%, fails CI). With the retest: sensitivity 97.8%, specificity 96.0% at 6/12. 8.9% of truly passing eyes are asked to check again | `eval/results/patients.md` |
| Same, with 5% of answers heard wrong | 99.3% within 1 line. Severe false pass 0.13% with no rule, 0.05% with the retest | same |
| Same, a person who only guesses | Severe false pass 1.74% with no rule, 1.08% with the retest | same |
| Own-voice matcher (research module, not in the app): held-out takes, 10 dB noise, computer voices | en 91.3%, kn 92.5%, te 80.0%, hi 77.5%, ta 75.0% correct (84.6% pooled, below my 90% bar). **0.4% wrong-confident** overall (worst: hi 2.5%). The app asks again for the rest | `eval/voicekey/RESULTS.md` |
| Sloan letters chart | Simulated, with gates (3 of 5 passes a line, luck 0.86%). 100.0% within 1 line. Severe false pass 0.00% typical, 0.04% for a guesser. The model has no letter-legibility term, so only people can test that. The pictures chart is a preview with no gates | `eval/results/patients.md` |
| Letter size | 6/6 at 3 m = 4.36 mm (unit test). The 6/60 E measures 43.6 mm on screen in a browser test | `tests/optics.test.ts`, `e2e/accuracy.spec.ts` |

**These numbers are synthetic** (virtual patients and computer voices), with one exception. I ran a small real-speech check: one speaker, 30 words through Sarvam on the live site. Tamil 10/10, Hindi 10/10, English 9/10. The miss was "can see" for "can't see", and the parser now handles it. Kannada is not tested yet. The recordings are not in the repo. The synthetic numbers test the procedure and the code, not real people. The clinical check, 30 to 50 people against a clinic chart, is planned for Round 3 (`docs/VALIDATION-PLAN.md`). The analysis for that study is ready: `npm run agreement -- eval/agreement-example.csv` prints bias and Bland-Altman limits on a synthetic example file. No native speaker has reviewed the language text yet (`docs/LANGUAGE-REVIEW.md`).

Screening only, not a prescription. Selling it in India would need a CDSCO licence and a clinical evidence file (my reading of the 2026 guidance, not legal advice: `docs/REGULATION.md`).
