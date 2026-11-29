# Simulated patients (synthetic, not people)

Each row: 10,000 virtual eyes, true acuity uniform from 6/4.8 to worse than 6/60, through the real staircase in `web/src/staircase.ts`.
Pure guessing passes 4 of 5 by luck 1.56% of the time (binomial floor), which bounds the "always guesses" screener row.
Referral line 6/12. "Severe false pass" = a truly 6/18-or-worse eye shown as a plain pass: the error that must not happen.
"Borderline" (`web/src/borderline.ts`) = result at the pass line or one line either side, decided by a shaky line (a pass with any wrong answer, or a fail one right answer short). A borderline eye is never a pass: the family is asked to check that eye again. So sensitivity and specificity count a borderline eye as "not passed", and the retest itself is not simulated.
"Severe false pass, no rule" is the same error if every measured pass counted (what the test did before the rule). "Truly passing eyes sent to retest" = eyes at or better than the pass line that would have passed but were flagged borderline: the cost in extra retests.
Observer model and limits: `eval/patients.ts`. This tests the procedure, not the phone, the lighting or a real person. Clinical check: `docs/VALIDATION-PLAN.md`.

| Scenario | Within 1 line | Exact line | Bias (logMAR) | Sensitivity | Specificity | Borderline (all eyes) | Truly passing eyes sent to retest | Severe false pass, no rule | Severe false pass, with rule | Mean E's | 95th pct E's |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Home check, typical answers (guess 50%, lapse 2%) | 99.5% | 79.7% | -0.017 | 99.3% | 71.1% | 12.1% | 26.5% | 0.11% | 0.04% | 11.3 | 17 |
| Home check, speech heard wrong 2% of the time | 99.4% | 79.5% | -0.015 | 99.5% | 70.0% | 12.7% | 27.1% | 0.23% | 0.02% | 11.6 | 18 |
| Home check, speech heard wrong 5% of the time | 99.3% | 79.0% | -0.011 | 99.6% | 65.5% | 13.6% | 30.8% | 0.13% | 0.02% | 11.9 | 20 |
| Home check, always guesses instead of "can't see" | 95.0% | 68.7% | -0.057 | 98.3% | 73.5% | 15.0% | 24.6% | 1.74% | 0.45% | 12.0 | 19 |
| Home check, distracted (lapse 5%) | 99.5% | 79.3% | -0.016 | 99.5% | 68.2% | 13.2% | 29.2% | 0.04% | 0.00% | 11.6 | 19 |
| Screener, one line 6/12, pass 3 of 5 (WHO) | — | — | — | 99.0% | 81.7% | 13.1% | 15.2% | 1.94% | 0.23% | 3.4 | 5 |
| Screener, one line 6/12, pass 4 of 5 (Indian school practice) | — | — | — | 99.8% | 77.8% | 6.1% | 12.9% | 0.18% | 0.05% | 2.9 | 5 |
| Screener 4 of 5, child always guesses | — | — | — | 99.2% | 78.7% | 9.6% | 14.2% | 1.53% | 0.33% | 3.2 | 5 |

**All gates pass.**
