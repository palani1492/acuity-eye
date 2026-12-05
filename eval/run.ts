/**
 * npm run eval: simulated-patient harness + gates. Exits 1 when a gate fails (CI runs this).
 * Writes eval/results/patients.json and eval/results/patients.md. Every number here is SIMULATED.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { simulate, type SimOptions, type SimReport } from './patients';
import { BORDERLINE_RULE } from '../web/src/borderline';

interface Scenario {
  id: string;
  label: string;
  opts: Partial<SimOptions>;
  /** Gates: the build fails if any is broken. */
  gate?: { maxFalsePassSevere: number; maxFalsePassSevereNoRule?: number; minWithinOneLine?: number; minSensitivity?: number };
  /** Sloan letters: own table, gated. */
  letters?: boolean;
  /** Preview chart (pictures): reported, labelled preview, never gated and not part of the scored evidence. */
  preview?: boolean;
}

const SCENARIOS: Scenario[] = [
  { id: 'base', label: 'Home check, typical answers (guess 50%, lapse 2%)', opts: {}, gate: { maxFalsePassSevere: 0.005, maxFalsePassSevereNoRule: 0.005, minWithinOneLine: 0.97, minSensitivity: 0.93 } },
  { id: 'recog2', label: 'Home check, speech heard wrong 2% of the time', opts: { recogError: 0.02 }, gate: { maxFalsePassSevere: 0.005, minWithinOneLine: 0.97 } },
  { id: 'recog5', label: 'Home check, speech heard wrong 5% of the time', opts: { recogError: 0.05 }, gate: { maxFalsePassSevere: 0.005, minWithinOneLine: 0.96 } },
  { id: 'guesser', label: 'Home check, always guesses instead of "can\'t see"', opts: { pGuess: 1 }, gate: { maxFalsePassSevere: 0.03, minWithinOneLine: 0.92 } },
  { id: 'lapse5', label: 'Home check, distracted (lapse 5%)', opts: { lapse: 0.05 }, gate: { maxFalsePassSevere: 0.005, minWithinOneLine: 0.96 } },
  { id: 'screen3', label: 'Screener, one line 6/12, pass 3 of 5 (WHO)', opts: { mode: 'fixed', fixedLine: '6/12' }, gate: { maxFalsePassSevere: 0.03 } },
  { id: 'screen4', label: 'Screener, one line 6/12, pass 4 of 5 (Indian school practice)', opts: { mode: 'fixed', fixedLine: '6/12', passNeeded: 4 }, gate: { maxFalsePassSevere: 0.005 } },
  { id: 'screen4g', label: 'Screener 4 of 5, child always guesses', opts: { mode: 'fixed', fixedLine: '6/12', passNeeded: 4, pGuess: 1 }, gate: { maxFalsePassSevere: 0.02 } },
  // ^ floor: pure guessing among 4 directions passes >=4 of 5 with p = 5·0.25⁴·0.75 + 0.25⁵ = 1.56%. No 5-E rule can beat it;
  //   the screener script teaches "say can't see" and the child points, so a screener can spot guessing.
  // ---- Preview charts: no gates. They show behaviour, they are not evidence (see docs/PREVIEW-CHARTS.md). ----
  // ---- Sloan letters (full chart since 30 Nov): gated like the E. ----
  { id: 'letters', label: 'Letters: adult, 10 letters (guess 1/10), pass 3 of 5', opts: { borderline: false, symbols: 10, passNeeded: 3 }, letters: true, gate: { maxFalsePassSevere: 0.005, minWithinOneLine: 0.97, minSensitivity: 0.93 } },
  { id: 'letters-g', label: 'Letters: adult who always guesses, 3 of 5', opts: { borderline: false, symbols: 10, passNeeded: 3, pGuess: 1 }, letters: true, gate: { maxFalsePassSevere: 0.01, minWithinOneLine: 0.95 } },
  { id: 'letters-s', label: 'Letters: screener, one line 6/12, 3 of 5, always guesses', opts: { borderline: false, symbols: 10, passNeeded: 3, pGuess: 1, mode: 'fixed', fixedLine: '6/12' }, letters: true, gate: { maxFalsePassSevere: 0.03 } },
  { id: 'prev-pictures', label: 'Pictures: child (guess 80%, lapse 8%, softer edge), 4 pictures, pass 4 of 5', opts: { borderline: false, symbols: 4, passNeeded: 4, pGuess: 0.8, lapse: 0.08, slope: 0.06 }, preview: true },
  { id: 'prev-pictures-s', label: 'Pictures: child, screener, one line 6/12, 4 of 5', opts: { borderline: false, symbols: 4, passNeeded: 4, pGuess: 0.8, lapse: 0.08, slope: 0.06, mode: 'fixed', fixedLine: '6/12' }, preview: true },
];

const pct = (x: number, d = 1) => (Number.isNaN(x) ? '—' : `${(x * 100).toFixed(d)}%`);
const failures: string[] = [];
const rows: (Scenario & { r: SimReport })[] = [];

for (const s of SCENARIOS) {
  const r = simulate({ ...s.opts, seed: 20261129 });
  rows.push({ ...s, r });
  const g = s.gate;
  if (!g) continue;
  if (r.falsePassSevere > g.maxFalsePassSevere) failures.push(`${s.id}: severe false pass ${pct(r.falsePassSevere, 2)} > ${pct(g.maxFalsePassSevere, 2)}`);
  if (g.maxFalsePassSevereNoRule !== undefined && r.falsePassSevereNoRule > g.maxFalsePassSevereNoRule) failures.push(`${s.id}: severe false pass without the borderline rule ${pct(r.falsePassSevereNoRule, 2)} > ${pct(g.maxFalsePassSevereNoRule, 2)}`);
  if (g.minWithinOneLine && r.withinOneLine < g.minWithinOneLine) failures.push(`${s.id}: within one line ${pct(r.withinOneLine)} < ${pct(g.minWithinOneLine)}`);
  if (g.minSensitivity && r.sensitivity < g.minSensitivity) failures.push(`${s.id}: sensitivity ${pct(r.sensitivity)} < ${pct(g.minSensitivity)}`);
}

const md = [
  '# Simulated patients (synthetic, not people)',
  '',
  'Each row: 10,000 virtual eyes, true acuity uniform from 6/4.8 to worse than 6/60, through the real staircase in `web/src/staircase.ts`.',
  'Pure guessing passes 4 of 5 by luck 1.56% of the time (binomial floor), which bounds the "always guesses" screener row.',
  'Referral line 6/12. "Severe false pass" = a truly 6/18-or-worse eye shown as a plain pass: the error that must not happen.',
  'Observer model and limits: `eval/patients.ts`. This tests the procedure, not the phone, the lighting or a real person. Clinical check: `docs/VALIDATION-PLAN.md`.',
  '',
  '| Scenario | Within 1 line | Exact line | Bias (logMAR) | Mean E\'s | 95th pct E\'s |',
  '|---|---|---|---|---|---|',
  ...rows.filter((x) => !x.preview && !x.letters).map(({ label, r }) => `| ${label} | ${pct(r.withinOneLine)} | ${pct(r.exactLine)} | ${Number.isNaN(r.bias) ? '—' : r.bias.toFixed(3)} | ${r.meanTrials.toFixed(1)} | ${r.p95Trials} |`),
  '',
  '## Borderline eyes and the retest',
  '',
  'A borderline eye (`web/src/borderline.ts`, rule `' + BORDERLINE_RULE + '`: the result is at the pass line or one line either side and all 5 E\'s were needed to decide that line) is never shown as a pass. The family is asked to check that eye again.',
  '"No rule" = every measured pass counts (what the test did before the rule). "Borderline = refer" = a borderline eye is simply not a pass, no retest. "With one retest" = a borderline eye runs the deciding staircase again (fresh random draws) and the second result decides; borderline again = amber, "see an optometrist", still not a pass.',
  '"Truly passing eyes sent to retest" = eyes at or better than the pass line that would have passed but were flagged borderline: the cost in extra retests.',
  '',
  '| Scenario | Borderline (all eyes) | Truly passing eyes sent to retest | Severe false pass, no rule | Severe false pass, borderline = refer | Severe false pass, with one retest | Sensitivity, borderline = refer | Specificity, borderline = refer | Sensitivity, with retest | Specificity, with retest | Still borderline after retest |',
  '|---|---|---|---|---|---|---|---|---|---|---|',
  ...rows.filter((x) => !x.preview && !x.letters).map(({ label, r }) => `| ${label} | ${pct(r.borderlineShare)} | ${pct(r.borderlineOfTruePass)} | ${pct(r.falsePassSevereNoRule, 2)} | ${pct(r.falsePassSevere, 2)} | ${pct(r.falsePassSevereRetest, 2)} | ${pct(r.sensitivity)} | ${pct(r.specificity)} | ${pct(r.sensitivityRetest)} | ${pct(r.specificityRetest)} | ${pct(r.stillBorderlineShare)} |`),
  '',
  failures.length ? `**Gate FAILED:** ${failures.join('; ')}` : '**All gates pass.**',
  '',
  '## Sloan letters chart (gated)',
  '',
  'Same 10,000 virtual eyes and the same real line logic, with 10 Sloan letters (guessing is right 1 time in 10) and a pass of 3 of 5. Chance of passing a 5-letter line by luck: 0.86%, below the home E at 3 of 5 (10.4%) and the screener E at 4 of 5 (1.56%). No borderline retest for letters. **Limit: the model has no letter-legibility term** (O/C/D are harder than others); only a study on people can show that.',
  '',
  '| Scenario | Within 1 line | Exact line | Bias (logMAR) | Sensitivity | Specificity | Severe false pass | Mean letters | 95th pct letters |',
  '|---|---|---|---|---|---|---|---|---|',
  ...rows.filter((x) => x.letters).map(({ label, r }) => `| ${label} | ${pct(r.withinOneLine)} | ${pct(r.exactLine)} | ${Number.isNaN(r.bias) ? '—' : r.bias.toFixed(3)} | ${pct(r.sensitivity)} | ${pct(r.specificity)} | ${pct(r.falsePassSevere, 2)} | ${r.meanTrials.toFixed(1)} | ${r.p95Trials} |`),
  '',
  '## Pictures chart preview (not validated, no gates)',
  '',
  'Pictures for ages 3 to 6: 4 pictures, pass 4 of 5 (luck 1.56%). Not part of the scored evidence; the app never gives a green from this chart.',
  '',
  '| Scenario | Within 1 line | Exact line | Bias (logMAR) | Sensitivity | Specificity | Severe false pass | Mean symbols | 95th pct symbols |',
  '|---|---|---|---|---|---|---|---|---|',
  ...rows.filter((x) => x.preview).map(({ label, r }) => `| Preview, ${label} | ${pct(r.withinOneLine)} | ${pct(r.exactLine)} | ${Number.isNaN(r.bias) ? '—' : r.bias.toFixed(3)} | ${pct(r.sensitivity)} | ${pct(r.specificity)} | ${pct(r.falsePassSevere, 2)} | ${r.meanTrials.toFixed(1)} | ${r.p95Trials} |`),
  '',
].join('\n');

mkdirSync('eval/results', { recursive: true });
writeFileSync('eval/results/patients.json', JSON.stringify(rows.map(({ id, label, gate, preview, letters, r }) => ({ id, label, ...(preview ? { preview: true } : { gate }), ...(letters ? { chart: 'letters' } : {}), ...r })), null, 2) + '\n');
writeFileSync('eval/results/patients.md', md);
console.log(md);
if (failures.length) process.exit(1);
