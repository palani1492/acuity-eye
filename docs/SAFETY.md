# Safety

This is a screening tool, not a prescription and not a diagnosis. Every result screen says **"Screening only. Not a prescription."**

## Rules built into the app
1. **Red flags beat the vision result.** Five yes/no questions come before the extra checks: sudden loss of sight, a curtain or shadow over sight, a painful red eye, an eye injury, and diabetes. Any of the first four shows **"Go to an eye hospital today"** in red, whatever the acuity. It says to call 108 only if the person cannot get there. The app never dials a number. Diabetes adds a yearly retina-check note. (`web/src/verdict.ts`, `urgent()`)
2. **No false "you're fine".** Pass is 6/12 in *each* eye (WHO 2023). The simulated-patient gate fails the build if a truly 6/18-or-worse eye passes more than 0.5% of the time (now 0.18% with no borderline rule, 0.09% with it and one retest). (`eval/run.ts`)
   `tests/no-reassurance.test.ts` scans every string in all 4 languages (`web/src/data/copy.json`) for "normal", "healthy", "fine", "all clear" and their Tamil, Hindi and Kannada equivalents; each allowed exception is named with a reason.
3. **Unheard is never wrong.** If speech is unclear, the app asks again, up to 2 times, then shows tap arrows. Only a recognised direction or "can't see" is scored. One direction misheard as another can still happen: the simulated-patient run with 2% and 5% of answers misheard still passes the gates.
4. **Borderline eyes are never a plain pass.** A result at the pass line or one line either side, where the last E decided the line, is amber: "check this eye again". One retest decides; if it is borderline again the result stays amber (see an optometrist). In the simulation about 9.2% of truly passing eyes are asked to retest (typical answers). (`web/src/borderline.ts`, `needsDoctor()` in `verdict.ts`)
5. **Pinhole tells glasses from disease.** If a weak eye does not improve with the pinhole, the result is red: see an eye doctor within a week. It does not say "you need glasses".
6. **Reading glasses are a suggestion to try, not a prescription.** The power by age is a common optometry rule of thumb and is shown only for ages 40 and over. Under 40, it says see an optometrist.
7. **Extra checks are hints.** The colour plates, Amsler grid and line clock add a note for the optometrist. The faint-letters contrast check and near-point finder are hints that never change the traffic light. None of them turns a refer into a pass.
8. **The pictures chart is capped.** The own-design pictures chart (ages 3 to 6) never shows green and carries a "not validated" mark in the result, the share link and the screener CSV (`docs/PREVIEW-CHARTS.md`). Sloan letters are the standard clinic (ETDRS) optotype; since 30 Nov they give a full result (green possible). A letters line passes on 3 of 5 (luck 0.86%, below the home E's 10.4% at 3 of 5 and the screener's 1.56% at 4 of 5), and letters have their own gates in the simulated-patient eval.
9. **Children** are tested by a teacher or health worker in screener mode. The child points and the adult answers.

## Privacy
- Results are kept on the phone (localStorage). No account, no server database.
- The family share link carries the result in the URL `#fragment`, which browsers do not send to the server.
- Camera distance preview (optional, only when the button is pressed): camera frames are read on the phone by a face detector served from this site. They are never uploaded, recorded or saved, and the camera is released when the guide closes. Only a number is kept, the camera's focal length from the optional one-tap calibration, in localStorage. It is an estimate and never changes scoring.
- Glasses prescription (preview): the photo is read by OCR (tesseract.js) on the phone. The photo is not uploaded or stored, no OCR request leaves our own origin, and the prescription is saved on the phone only. It is never put in the share link or the URL fragment.
- The calendar reminder (.ics) has no health detail, only "eye re-check".
- Voice: the live site has a Sarvam key, so short audio clips go to Sarvam for speech-to-text and are not stored by the app. If Sarvam fails or the daily cap is reached, the browser's own recogniser is used (in Chrome it runs on Google's servers). The own-voice matcher (offline MFCC + DTW) is evaluated in `eval/voicekey/` but not wired into the app yet.

- Referral slip, FHIR file and history: made and kept on the phone. The slip's QR code holds the same share link as WhatsApp. The FHIR file is an export for a clinic to read; nothing is sent anywhere, and it holds only the first name, results and date.
- Optional neural speech detector (Silero, off by default): runs on the phone from files served from this site; it only finds where speech starts and ends. The trimmed audio then follows the same path as before (Sarvam or the browser).

## Limits we state openly
- Screen limit: when a phone screen cannot draw a finer line, the last testable line ends the chart and a pass reads "or better".
- Tamil, Hindi and Kannada text is machine-translated and has had no native-speaker review (`docs/LANGUAGE-REVIEW.md`).
- All accuracy numbers so far are synthetic. The real-people check is `docs/VALIDATION-PLAN.md`.
- Phone screens, room light and distance vary. The card match fixes screen size; distance relies on a tape, tiles or arm spans.
- It does not test for glaucoma, retinal detachment, squint or eye pressure. The red-flag questions route those symptoms to a hospital.
