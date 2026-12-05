# Letters and pictures charts

> **30 Nov update:** Sloan letters are now a full chart, picked on the cover-eye screen. They give a full result with no amber cap, because Sloan letters are the clinic (ETDRS) optotype. A line passes on 3 of 5 (luck 0.86%); there is no borderline retest for letters. Letters have their own gated rows in `eval/results/patients.md` (severe false pass 0.00% for a typical adult). Only the pictures chart is still a preview. The text below is the original preview note.

Setting: home screen (and screener setup), "Chart type". Default is the tumbling E. The judges' sample run always uses the E.

- **Letters** (adults who read English letters): Sloan letters C D H K N O R S V Z, our own stroke drawings on the E's 5x5 grid (stroke 1, same outer size at every line). Answer by a 10-letter keypad, a keyboard key, or voice ("see", "dee", "aitch/edge", "kay", "en", "oh/zero", "aar", "ess", "vee", "zed/zee", plus Hindi, Tamil, Kannada and Telugu script spellings, `web/src/letters.ts`).
- **Pictures** (children 3 to 6): house, ball, square, heart, our own drawings (not the LEA symbols). The child names or points; an adult taps a 4-card keypad. No listening.

Pass rule (5 symbols per line): letters 3 of 5 (guessing at 1/10 passes a line 0.86% of the time, less than the home E at 3 of 5, 10.4%, and the screener E at 4 of 5, 1.56%); pictures 4 of 5 (guess 1/4, 1.56%).

Rules in the app: labelled "Preview — not yet validated"; the result shows the line and "Preview chart: confirm with an eye check"; the light is amber at most (never green); no glasses advice from a capped pass; the share link and screener CSV carry the preview mark. The simulated rows in `eval/results/patients.md` are labelled preview, have no gates and are not scored evidence. The simulation has no symbol-legibility term, so only a study on people can show whether some symbols are harder.

Spoken clips: the preview result headline (`opt.head`) has no recorded clip; it falls back to the browser voice. It is not in `scripts/spoken-keys.json` because `tests/audio.test.ts` requires a rendered clip for every listed key.
