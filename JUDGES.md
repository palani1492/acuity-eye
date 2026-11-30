# For judges: 5 steps, about 5 minutes

Live app: **https://acuity-eye.vercel.app** (phone or laptop, Chrome or Safari). No sign-in. Results are kept on the phone; no server stores them.

## 1. Watch a full check with no mic (60–90 s)

Open **https://acuity-eye.vercel.app/?sample=1**

You should see:
- A banner: *"Sample run: answers are scripted. Nothing is saved."*
- The big tumbling E getting smaller, and a caption with the scripted answer, e.g. *Amma says: "left"*.
- It ends on the **result screen**, amber: *"Distance vision is weak. Glasses will most likely help."*
  - Right eye **6/9**. Left eye **6/18**, *with pinhole: 6/9*. The pinhole improved it, so glasses will likely fix it.
  - Reading: **N8**, so small print is hard. It suggests reading glasses of about **+2.00** for age 54, to try and then confirm at an eye test.
  - **See what Amma sees:** a bus board and shop sign blurred to her measured sight, next to a sharp version "With glasses". This is Peek Vision's sight-simulator idea. Families buy and wear glasses when they see the difference.
  - Each eye also shows 20/x and logMAR for doctors, e.g. *20/60 · logMAR 0.48*.
  - **Estimated glasses card**, laid out like a printed slip (R/L × SPH, CYL, AXIS, ADD): an SPH range per eye, *possible* astigmatism from the line clock (no axis: not measured) and the reading add. If a glasses slip is saved, it asks whether those glasses were worn and shows the change from the old slip. Labelled *Estimate from a screening, not a prescription*.
  - Where to go for a free check, a WhatsApp share button and a calendar reminder.
  - *"Screening only. Not a prescription."*

## 2. The same in Tamil

Open **https://acuity-eye.vercel.app/?sample=1&lang=ta**

The app speaks in recorded Tamil (Sarvam Bulbul clips, committed in `web/public/audio/ta/`). Captions show Tamil answer words such as *இடது* (left) and *மேலே* (up). Hindi: `&lang=hi`. Kannada: `&lang=kn`.

## 3. Do it yourself, with taps or your voice

1. On the home page, tap **Start eye check**. Type a name and age.
2. **Card size:** hold any bank or ID card against the screen and drag until the box matches it. This sets the true letter size.
3. **Distance:** stand 3 m away, or count 5 floor tiles of 60 cm. Prop the phone at eye height.
4. Tap **Start** and walk back to the mark while a countdown runs (say **"start"** to skip it). Cover one eye. Say **up / down / left / right** or **"can't see"**, or tap the arrows.
   - If the app can't hear you, it asks again and never scores that as wrong. After 2 tries it says a helper can tap the arrows.
   - **No walking back:** the second eye and the pinhole retest start when you say **"start"** from the mark (**"wait"** pauses, **"skip"** skips the pinhole), or by themselves after a countdown. The same holds for the red-green extra check, which is read from the mark.
   - Say **"no, left"** to fix your last answer.
5. Answer the 5 yes/no safety questions. You can answer as soon as you have read one: the mic is open while it is read out, and the app ignores its own voice. Any "yes" (sudden loss, a curtain over your sight, pain, injury) shows **"Go to an eye hospital today"**.

Voice on the live site uses Sarvam speech-to-text (Saaras): each short answer clip is sent to Sarvam and not stored by the app. If Sarvam is busy, out of credit or over the daily cap, the app switches to the browser's speech recogniser (in Chrome that runs on Google's servers). Taps always work.

### Previews (built, not scored)

- **Brightness and glare checklist:** on the distance screen, three lines before you start: screen brightness to full, no window or bright light behind the phone, room lights on. Text only.
- **Voice badge and haptics:** a small badge shows which speech path is live (Sarvam, browser, off, or *Sample run*). On a phone that can vibrate, an accepted answer gives a short tick, "didn't catch that" a double pulse and a distance alert a long buzz. iPhone has no vibration in the browser, so nothing happens there.
- **Camera distance guide:** on the distance screen tap *Check my distance with the camera (preview)*. The front camera finds your face and says *Step back*, *Come closer* or *Stop, you're at about 3.0 m*. Frames stay on the phone (MediaPipe face detector served from this site). It works best within about 2 m; at 3 m use the tape or tiles.
- **Glasses prescription from a photo:** on the details screen (or under *More checks and tools* on the result screen) tap *Add glasses prescription from a photo (preview)*. On-device text recognition (tesseract.js) fills the right and left eye numbers; check them and save. It stays on the phone and is never in the share link. The result then shows *Glasses on file*.
- **Result screen extras (real checks, not the sample run):** under the *More checks and tools* disclosure are the faint-letters contrast check (Pelli-Robson-like) and the near-point finder, both hints that never change the traffic light, plus a FHIR file for a clinic (an export, not an integration). Outside it: a printable A5 referral slip with a QR code of the share link, the person's trend from earlier checks, and, after a referral, a *Did you go?* question (asked again on the home screen when the app is reopened a day or more later). All of it stays on the phone.
- **Letters and pictures charts:** home screen, *Chart type*. Results are capped at amber and marked not validated (`docs/PREVIEW-CHARTS.md`). The sample run always uses the E.
- **Optional neural speech detector:** `?vad=silero` or the collapsed *Experimental* setting under the voice toggle (shown only when server speech is on). Off by default. About 17.7 MB of model and wasm load only when it is switched on; the service worker does not precache them.
- **Borderline eye:** if an eye's result sits at the pass line and the last E decided it, the result is amber with *check this eye again* and one retest. The sample run never lands on this.

## 4. Screener mode (teacher or health worker)

On the home page, tap **Teacher or health worker? Screen a group**. Name the group (e.g. *Class 5B*), pick the pass line (6/9 for schools, 6/12 or 6/18 for adults) and test each child. The child points and you swipe the E the same way (as in Peek Acuity) or tap the arrow. The summary lists the children to refer first, and you can download a CSV.

## 5. Run it and check the evidence yourself

```bash
npm ci
npm run check        # TypeScript + 448 unit tests + the simulated-patient gate
npx playwright test  # 273 browser tests (some skip on WebKit: WebKit has no fake camera, mic or speech voices, layout checks run on laptop only): iPhone (Safari engine), Android phone, laptop; all speech stubbed
docker compose up    # http://localhost:3000, works with no API key
```

| Evidence | Result | Where |
|---|---|---|
| Simulated patients: 10,000 virtual eyes per scenario through the real staircase | 99.5% within 1 line of true acuity. **A 6/18-or-worse eye passed 0.11% of the time** with no borderline rule and 0.09% with the borderline rule and one retest (gate: under 0.5%, fails CI). With the retest: sensitivity 97.8%, specificity 96.0% at 6/12; 8.9% of truly passing eyes are asked to check again | `eval/results/patients.md` |
| Same, with speech heard wrong 5% of the time | 99.3% within 1 line; severe false pass 0.13% with no rule, 0.05% with the retest | same |
| Own-voice matcher (research module, not wired into the app yet): held-out takes, 10 dB noise | en 91%, kn 93%, hi 78%, ta 75% correct; **0–2.5% wrong-confident**, the rest re-asked | `eval/voicekey/RESULTS.md` |
| Letters and pictures charts | Simulated rows exist, labelled preview, with no gates and no weight as evidence | same |
| Letter size | 6/6 at 3 m = 4.36 mm (unit test); the 6/60 E measures 43.6 mm on screen in a browser test | `tests/optics.test.ts`, `e2e/check.spec.ts` |

**These numbers are synthetic** (virtual patients and computer voices), except one small real-speech check: one speaker, 30 words through Sarvam on the live site, Tamil 10/10, Hindi 10/10, English 9/10 (the miss, "can see" for can't see, is now handled; Kannada not yet). They test the procedure and the code, not real people. The clinical check, 30–50 people against a clinic chart, is planned for Round 3 (`docs/VALIDATION-PLAN.md`). Analysis for that study is ready: `npm run agreement -- eval/agreement-example.csv` prints bias and Bland-Altman limits on a synthetic example file. Language text has had no native-speaker review yet (`docs/LANGUAGE-REVIEW.md`).
