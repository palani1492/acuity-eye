# Simulated patients (synthetic, not people)

Each row: 10,000 virtual eyes, true acuity uniform from 6/4.8 to worse than 6/60, through the real staircase in `web/src/staircase.ts`.
Pure guessing passes 4 of 5 by luck 1.56% of the time (binomial floor), which bounds the "always guesses" screener row.
Referral line 6/12. "Severe false pass" = a truly 6/18-or-worse eye that the test passed: the error that must not happen.
Observer model and limits: `eval/patients.ts`. This tests the procedure, not the phone, the lighting or a real person. Clinical check: `docs/VALIDATION-PLAN.md`.

| Scenario | Within 1 line | Exact line | Bias (logMAR) | Sensitivity | Specificity | Severe false pass | Mean E's | 95th pct E's |
|---|---|---|---|---|---|---|---|---|
| Home check, typical answers (guess 50%, lapse 2%) | 99.5% | 79.7% | -0.017 | 97.0% | 97.6% | 0.11% | 11.3 | 17 |
| Home check, speech heard wrong 2% of the time | 99.4% | 79.5% | -0.015 | 96.9% | 97.1% | 0.23% | 11.6 | 18 |
| Home check, speech heard wrong 5% of the time | 99.3% | 79.0% | -0.011 | 97.1% | 96.3% | 0.13% | 11.9 | 20 |
| Home check, always guesses instead of "can't see" | 95.0% | 68.7% | -0.057 | 92.4% | 98.2% | 1.74% | 12.0 | 19 |
| Home check, distracted (lapse 5%) | 99.5% | 79.3% | -0.016 | 97.0% | 97.4% | 0.04% | 11.6 | 19 |
| Screener, one line 6/12, pass 3 of 5 (WHO) | — | — | — | 95.5% | 96.9% | 1.94% | 3.4 | 5 |
| Screener, one line 6/12, pass 4 of 5 (Indian school practice) | — | — | — | 99.2% | 90.7% | 0.18% | 2.9 | 5 |
| Screener 4 of 5, child always guesses | — | — | — | 97.0% | 92.9% | 1.53% | 3.2 | 5 |

**All gates pass.**

## Preview charts (not validated, no gates)

Same 10,000 virtual eyes and the same real line logic, with the guess rate of the chart: letters 1 in 10, pictures 1 in 4. **Preview: the model has no symbol-legibility term**, so it cannot show that some letters (O/C/D) or pictures are harder than others; only a study on people can. These rows are not part of the scored evidence above and the app never gives a green from these charts.
Chance of passing a 5-symbol line by luck: tumbling E 3 of 5 = 10.4%, E 4 of 5 = 1.56%, letters 3 of 5 = 0.86%, pictures 4 of 5 = 1.56%.

| Scenario | Within 1 line | Exact line | Bias (logMAR) | Sensitivity | Specificity | Severe false pass | Mean symbols | 95th pct symbols |
|---|---|---|---|---|---|---|---|---|
| Preview, Letters: adult, 10 letters (guess 1/10), pass 3 of 5 | 100.0% | 82.8% | -0.004 | 97.9% | 96.6% | 0.00% | 11.0 | 17 |
| Preview, Letters: adult who always guesses, 3 of 5 | 99.8% | 81.5% | -0.011 | 97.4% | 96.8% | 0.04% | 11.2 | 17 |
| Preview, Letters: screener, one line 6/12, 3 of 5, always guesses | — | — | — | 96.7% | 97.0% | 0.81% | 3.4 | 5 |
| Preview, Pictures: child (guess 80%, lapse 8%, softer edge), 4 pictures, pass 4 of 5 | 97.2% | 65.0% | 0.043 | 98.2% | 85.2% | 0.11% | 12.4 | 21 |
| Preview, Pictures: child, screener, one line 6/12, 4 of 5 | — | — | — | 97.4% | 83.6% | 0.92% | 3.1 | 5 |
