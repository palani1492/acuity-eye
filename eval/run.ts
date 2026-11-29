/**
 * npm run eval: simulated-patient harness + gates. Exits 1 when a gate fails (CI runs this).
 * Writes eval/results/patients.json and eval/results/patients.md. Every number here is SIMULATED.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { simulate, type SimOptions, type SimReport } from './patients';

interface Scenario {
  id: string;
  label: string;
  opts: Partial<SimOptions>;
  /** Gates: the build fails if any is broken. */
  gate: { maxFalsePassSevere: number; maxFalsePassSevereNoRule?: number; minWithinOneLine?: number; minSensitivity?: number };
}

const SCENARIOS: Scenario[] = [
  { id: 'base', label: 'Home check, typical answers (guess 50%, lapse 2%)', opts: {}, gate: { maxFalsePassSevere: 0.005, maxFalsePassSevereNoRule: 0.005, minWithinOneLine: 0.97, minSensitivity: 0.93 } },
  { id: 'recog2', label: 'Home check, speech heard wrong 2% of the time', opts: { recogError: 0.02 }, gate: { maxFalsePassSevere: 0.005, minWithinOneLine: 0.97 } },
  { id: 'recog5', label: 'Home check, speech heard wrong 5% of the time', opts: { recogError: 0.05 }, gate: { maxFalsePassSevere: 0.005, minWithinOneLine: 0.96 } },
  { id: 'guesser', label: 'Home check, always guesses instead of "can\'t see"', opts: { pGuess: 1 }, gate: { maxFalsePassSevere: 0.005, minWithinOneLine: 0.92 } },
  { id: 'lapse5', label: 'Home check, distracted (lapse 5%)', opts: { lapse: 0.05 }, gate: { maxFalsePassSevere: 0.005, minWithinOneLine: 0.96 } },
  { id: 'screen3', label: 'Screener, one line 6/12, pass 3 of 5 (WHO)', opts: { mode: 'fixed', fixedLine: '6/12' }, gate: { maxFalsePassSevere: 0.03 } },
  { id: 'screen4', label: 'Screener, one line 6/12, pass 4 of 5 (Indian school practice)', opts: { mode: 'fixed', fixedLine: '6/12', passNeeded: 4 }, gate: { maxFalsePassSevere: 0.005 } },
  { id: 'screen4g', label: 'Screener 4 of 5, child always guesses', opts: { mode: 'fixed', fixedLine: '6/12', passNeeded: 4, pGuess: 1 }, gate: { maxFalsePassSevere: 0.02 } },
  // ^ floor: pure guessing among 4 directions passes >=4 of 5 with p = 5·0.25⁴·0.75 + 0.25⁵ = 1.56%. No 5-E rule can beat it;
  //   the screener script teaches "say can't see" and the child points, so a screener can spot guessing.
];

const pct = (x: number, d = 1) => (Number.isNaN(x) ? '—' : `${(x * 100).toFixed(d)}%`);
const failures: string[] = [];
const rows: (Scenario & { r: SimReport })[] = [];

for (const s of SCENARIOS) {
  const r = simulate({ ...s.opts, seed: 20261129 });
  rows.push({ ...s, r });
  const g = s.gate;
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
  '"Borderline" (`web/src/borderline.ts`) = result at the pass line or one line either side, decided by a shaky line (a pass with any wrong answer, or a fail one right answer short). A borderline eye is never a pass: the family is asked to check that eye again. So sensitivity and specificity count a borderline eye as "not passed", and the retest itself is not simulated.',
  '"Severe false pass, no rule" is the same error if every measured pass counted (what the test did before the rule). "Truly passing eyes sent to retest" = eyes at or better than the pass line that would have passed but were flagged borderline: the cost in extra retests.',
  'Observer model and limits: `eval/patients.ts`. This tests the procedure, not the phone, the lighting or a real person. Clinical check: `docs/VALIDATION-PLAN.md`.',
  '',
  '| Scenario | Within 1 line | Exact line | Bias (logMAR) | Sensitivity | Specificity | Borderline (all eyes) | Truly passing eyes sent to retest | Severe false pass, no rule | Severe false pass, with rule | Mean E\'s | 95th pct E\'s |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...rows.map(({ label, r }) => `| ${label} | ${pct(r.withinOneLine)} | ${pct(r.exactLine)} | ${Number.isNaN(r.bias) ? '—' : r.bias.toFixed(3)} | ${pct(r.sensitivity)} | ${pct(r.specificity)} | ${pct(r.borderlineShare)} | ${pct(r.borderlineOfTruePass)} | ${pct(r.falsePassSevereNoRule, 2)} | ${pct(r.falsePassSevere, 2)} | ${r.meanTrials.toFixed(1)} | ${r.p95Trials} |`),
  '',
  failures.length ? `**Gate FAILED:** ${failures.join('; ')}` : '**All gates pass.**',
  '',
].join('\n');

mkdirSync('eval/results', { recursive: true });
writeFileSync('eval/results/patients.json', JSON.stringify(rows.map(({ id, label, gate, r }) => ({ id, label, gate, ...r })), null, 2) + '\n');
writeFileSync('eval/results/patients.md', md);
console.log(md);
if (failures.length) process.exit(1);
