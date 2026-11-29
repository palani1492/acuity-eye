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
  - Where to go for a free check, a WhatsApp share button and a calendar reminder.
  - *"Screening only. Not a prescription."*

## 2. The same in Tamil

Open **https://acuity-eye.vercel.app/?sample=1&lang=ta**

The app speaks in recorded Tamil (Sarvam Bulbul clips, committed in `web/public/audio/ta/`). Captions show Tamil answer words such as *இடது* (left) and *மேலே* (up). Hindi: `&lang=hi`. Kannada: `&lang=kn`.

## 3. Do it yourself, with taps or your voice

1. On the home page, tap **Start eye check**. Type a name and age.
2. **Card size:** hold any bank or ID card against the screen and drag until the box matches it. This sets the true letter size.
3. **Distance:** stand 3 m away, or count 5 floor tiles of 60 cm. Prop the phone at eye height.
4. Cover one eye. Say **up / down / left / right** or **"can't see"**, or tap the arrows.
   - If the app can't hear you, it asks again and never scores that as wrong. After 2 tries it shows the arrows.
   - Say **"no, left"** to fix your last answer.
5. Answer the 5 yes/no safety questions. Any "yes" (sudden loss, a curtain over your sight, pain, injury) shows **"Go to an eye hospital today"**.

Voice on the live site uses Sarvam speech-to-text (Saaras): each short answer clip is sent to Sarvam and not stored by the app. If Sarvam is busy, out of credit or over the daily cap, the app switches to the browser's speech recogniser (in Chrome that runs on Google's servers). Taps always work.

### Previews (built, not scored)

- **Camera distance guide:** on the distance screen tap *Check my distance with the camera (preview)*. The front camera finds your face and says *Step back*, *Come closer* or *Stop, you're at about 3.0 m*. Frames stay on the phone (MediaPipe face detector served from this site). It works best within about 2 m; at 3 m use the tape or tiles.
- **Glasses prescription from a photo:** on the details or result screen tap *Add glasses prescription from a photo (preview)*. On-device text recognition (tesseract.js) fills the right and left eye numbers; check them and save. It stays on the phone and is never in the share link. The result then shows *Glasses on file*.

## 4. Screener mode (teacher or health worker)

On the home page, tap **Teacher or health worker? Screen a group**. Name the group (e.g. *Class 5B*), pick the pass line (6/9 for schools, 6/12 or 6/18 for adults) and test each child. The child points and you swipe the E the same way (as in Peek Acuity) or tap the arrow. The summary lists the children to refer first, and you can download a CSV.

## 5. Run it and check the evidence yourself

```bash
npm ci
npm run check        # TypeScript + 150 unit tests + the simulated-patient gate
npx playwright test  # 44 browser tests, phone and laptop sizes; all speech stubbed
docker compose up    # http://localhost:3000, works with no API key
```

| Evidence | Result | Where |
|---|---|---|
| Simulated patients: 10,000 virtual eyes per scenario through the real staircase | 99.5% within 1 line of true acuity; sensitivity 97.0%, specificity 97.6% at 6/12; **a 6/18-or-worse eye passed 0.11% of the time** (gate: under 0.5%, fails CI) | `eval/results/patients.md` |
| Same, with speech heard wrong 5% of the time | 99.3% within 1 line; severe false pass 0.13% | same |
| Own-voice matcher (research module, not wired into the app yet): held-out takes, 10 dB noise | en 91%, kn 93%, hi 78%, ta 75% correct; **0–2.5% wrong-confident**, the rest re-asked | `eval/voicekey/RESULTS.md` |
| Letter size | 6/6 at 3 m = 4.36 mm (unit test); the 6/60 E measures 43.6 mm on screen in a browser test | `tests/optics.test.ts`, `e2e/check.spec.ts` |

**All of these numbers are synthetic** (virtual patients and computer voices). They test the procedure and the code, not real people. The clinical check, 30–50 people against a clinic chart, is planned for Round 3 (`docs/VALIDATION-PLAN.md`).
