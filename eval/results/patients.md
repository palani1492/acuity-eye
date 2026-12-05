# Simulated patients (synthetic, not people)

Each row: 10,000 virtual eyes, true acuity uniform from 6/4.8 to worse than 6/60, through the real staircase in `web/src/staircase.ts`.
Pure guessing passes 4 of 5 by luck 1.56% of the time (binomial floor), which bounds the "always guesses" screener row.
Referral line 6/12. "Severe false pass" = a truly 6/18-or-worse eye shown as a plain pass: the error that must not happen.
Observer model and limits: `eval/patients.ts`. This tests the procedure, not the phone, the lighting or a real person. Clinical check: `docs/VALIDATION-PLAN.md`.

| Scenario | Within 1 line | Exact line | Bias (logMAR) | Mean E's | 95th pct E's |
|---|---|---|---|---|---|
| Home check, typical answers (guess 50%, lapse 2%) | 99.4% | 79.9% | -0.017 | 11.3 | 17 |
| Home check, speech heard wrong 2% of the time | 99.4% | 79.4% | -0.014 | 11.6 | 18 |
| Home check, speech heard wrong 5% of the time | 99.3% | 79.0% | -0.010 | 11.8 | 20 |
| Home check, always guesses instead of "can't see" | 95.0% | 68.4% | -0.057 | 12.1 | 19 |
| Home check, distracted (lapse 5%) | 99.4% | 80.1% | -0.014 | 11.6 | 19 |
| Screener, one line 6/12, pass 3 of 5 (WHO) | — | — | — | 3.4 | 5 |
| Screener, one line 6/12, pass 4 of 5 (Indian school practice) | — | — | — | 2.9 | 5 |
| Screener 4 of 5, child always guesses | — | — | — | 3.1 | 5 |

## Borderline eyes and the retest

A borderline eye (`web/src/borderline.ts`, rule `narrow`: the result is at the pass line or one line either side and all 5 E's were needed to decide that line) is never shown as a pass. The family is asked to check that eye again.
"No rule" = every measured pass counts (what the test did before the rule). "Borderline = refer" = a borderline eye is simply not a pass, no retest. "With one retest" = a borderline eye runs the deciding staircase again (fresh random draws) and the second result decides; borderline again = amber, "see an optometrist", still not a pass.
"Truly passing eyes sent to retest" = eyes at or better than the pass line that would have passed but were flagged borderline: the cost in extra retests.

| Scenario | Borderline (all eyes) | Truly passing eyes sent to retest | Severe false pass, no rule | Severe false pass, borderline = refer | Severe false pass, with one retest | Sensitivity, borderline = refer | Specificity, borderline = refer | Sensitivity, with retest | Specificity, with retest | Still borderline after retest |
|---|---|---|---|---|---|---|---|---|---|---|
| Home check, typical answers (guess 50%, lapse 2%) | 6.1% | 9.2% | 0.18% | 0.09% | 0.09% | 98.3% | 88.3% | 97.8% | 96.0% | 1.5% |
| Home check, speech heard wrong 2% of the time | 6.4% | 10.2% | 0.20% | 0.05% | 0.05% | 98.3% | 86.7% | 97.8% | 95.3% | 1.4% |
| Home check, speech heard wrong 5% of the time | 6.3% | 10.1% | 0.07% | 0.02% | 0.02% | 98.7% | 85.5% | 98.3% | 93.9% | 1.6% |
| Home check, always guesses instead of "can't see" | 8.0% | 8.7% | 1.89% | 0.91% | 0.95% | 95.8% | 90.0% | 94.4% | 97.8% | 1.7% |
| Home check, distracted (lapse 5%) | 6.4% | 9.3% | 0.22% | 0.16% | 0.16% | 98.3% | 88.3% | 97.7% | 96.1% | 1.3% |
| Screener, one line 6/12, pass 3 of 5 (WHO) | 8.6% | 4.0% | 1.78% | 0.64% | 0.66% | 97.7% | 92.7% | 97.2% | 96.9% | 1.3% |
| Screener, one line 6/12, pass 4 of 5 (Indian school practice) | 6.4% | 13.6% | 0.24% | 0.04% | 0.04% | 99.9% | 77.7% | 99.8% | 87.1% | 1.4% |
| Screener 4 of 5, child always guesses | 9.3% | 13.4% | 1.76% | 0.57% | 0.59% | 99.1% | 78.4% | 99.0% | 88.1% | 1.7% |

**All gates pass.**

## Sloan letters chart (gated)

Same 10,000 virtual eyes and the same real line logic, with 10 Sloan letters (guessing is right 1 time in 10) and a pass of 3 of 5. Chance of passing a 5-letter line by luck: 0.86%, below the E at 4 of 5 (1.56%). No borderline retest for letters. **Limit: the model has no letter-legibility term** (O/C/D are harder than others); only a study on people can show that.

| Scenario | Within 1 line | Exact line | Bias (logMAR) | Sensitivity | Specificity | Severe false pass | Mean letters | 95th pct letters |
|---|---|---|---|---|---|---|---|---|
| Letters: adult, 10 letters (guess 1/10), pass 3 of 5 | 100.0% | 82.8% | -0.004 | 97.9% | 96.6% | 0.00% | 11.0 | 17 |
| Letters: adult who always guesses, 3 of 5 | 99.8% | 81.5% | -0.011 | 97.4% | 96.8% | 0.04% | 11.2 | 17 |
| Letters: screener, one line 6/12, 3 of 5, always guesses | — | — | — | 96.7% | 97.0% | 0.81% | 3.4 | 5 |

## Pictures chart preview (not validated, no gates)

Pictures for ages 3 to 6: 4 pictures, pass 4 of 5 (luck 1.56%). Not part of the scored evidence; the app never gives a green from this chart.

| Scenario | Within 1 line | Exact line | Bias (logMAR) | Sensitivity | Specificity | Severe false pass | Mean symbols | 95th pct symbols |
|---|---|---|---|---|---|---|---|---|
| Preview, Pictures: child (guess 80%, lapse 8%, softer edge), 4 pictures, pass 4 of 5 | 97.2% | 64.4% | 0.044 | 98.4% | 84.3% | 0.20% | 12.5 | 21 |
| Preview, Pictures: child, screener, one line 6/12, 4 of 5 | — | — | — | 97.7% | 83.0% | 0.85% | 3.1 | 5 |
