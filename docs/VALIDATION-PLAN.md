# Validation plan (Round 3)

Everything measured so far is synthetic: virtual patients (`eval/results/patients.md`) and computer voices (`eval/voicekey/RESULTS.md`). They test the procedure and the code. This plan measures the app on real people against a clinic chart.

## Question
On a normal phone in a normal room, does the voice-scored tumbling E give the same acuity as a clinic chart? Does it refer the people a clinic would refer?

## Design
- **Who:** 30–50 adults and children aged 8 or over, at one optometry clinic or vision centre in Chennai. Include people with glasses, cataract and normal sight, and speakers of Tamil and English (Hindi and Kannada if available). Written consent, no names stored.
- **Reference:** the clinic's ETDRS or Snellen chart at the clinic's distance, scored letter by letter by the optometrist, each eye, habitual correction.
- **Index test:** the app on 2–3 common Android phones and one iPhone, at 3 m, set up by the person or a family member from the on-screen steps only. Voice answers in the person's language, taps if voice fails.
- **Order:** randomised (app first or chart first) so learning does not favour one side. The optometrist does not see the app result.
- **Repeat:** 10 people repeat the app test after 10 minutes, for test-retest.

## What we report
| Measure | Target | Why |
|---|---|---|
| Bias and 95% limits of agreement vs the chart (Bland-Altman, logMAR) | Bias within ±0.05; limits within ±0.2 | Peek Acuity reported a 0.07 mean difference (Bastawrous 2015, JAMA Ophthalmol) |
| Test-retest 95% limits | Within ±0.2 logMAR | Comparable to V@home (Han 2019) |
| Sensitivity and specificity for refer (worse than 6/12 in either eye) | Sensitivity 85% or more | WHO 2023 screening handbook pass line |
| Severe false pass: a chart 6/18-or-worse eye that the app passed | 0 | The error that must not happen |
| Voice: share of answers heard right first time, re-asks, wrong-confident | Wrong-confident under 2% | "Unclear" is safe; a confident wrong answer is not |
| Time per person, and how many needed help to set up | Under 5 min; most set up alone | Families use it at home with no one to help |

Analysis: `npm run agreement -- results.csv` (columns id, eye, chart_logmar, app_logmar[, repeat_logmar]) prints bias, 95% limits of agreement, % within ±0.1 and ±0.2 logMAR and the test-retest repeatability, and writes a Bland-Altman SVG.
Format example with synthetic numbers: `eval/agreement-example.csv`.

## Known risks we will measure, not assume
- Distance: a 10% error in distance gives about 0.04 logMAR. We log the method used (tape, tiles, arm spans).
- Screen size: the card match is checked against a ruler on the clinic phone (Peek's 38–42 mm check).
- Room light: we note lux with a phone meter (Peek used 80–300 lux).
- Children: left/right confusion under age 8. Children point and an adult answers (screener mode).

## Ethics and data
No names or photos. Results go into a sheet with an ID, age band, sex, language and the two acuities. We ask the clinic's head optometrist to supervise.
