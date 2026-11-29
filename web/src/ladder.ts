import { h } from "./ui";

/**
 * Clinic-chart cues on the test screen: a slim ladder of chart lines (current line marked, passed lines ticked)
 * and the answers on the current line as dots. Both are drawn from the staircase history after every answer,
 * so undo and "no, left" corrections show at once. Display only: they never change what is scored.
 */
export interface LadderEntry {
  phase: "probe" | "line";
  lineIdx: number;
  dir: string;
  answer: string;
}
export interface LadderRules {
  mode: "threshold" | "fixed";
  perLine: number;
  passNeeded: number;
}

export function ladderView(names: readonly string[]) {
  const rungs = names.map((n) => h("li", { class: "rung" }, h("span", {}, n)));
  const ladder = h(
    "ol",
    { class: "ladder", "data-testid": "ladder", "aria-hidden": "true" },
    ...rungs,
  );
  const dots = h("span", {
    class: "line-dots",
    "data-testid": "line-dots",
    "aria-hidden": "true",
  });
  const update = (
    hist: readonly LadderEntry[],
    cur: number,
    rules: LadderRules,
  ) => {
    const failAt = rules.perLine - rules.passNeeded + 1;
    rungs.forEach((li, i) => {
      const line = hist.filter((e) => e.lineIdx === i && e.phase === "line");
      const right = line.filter((e) => e.answer === e.dir).length;
      const probeRight = hist.some(
        (e) => e.lineIdx === i && e.phase === "probe" && e.answer === e.dir,
      );
      const wrong = line.length - right;
      li.dataset.state =
        i === cur
          ? "now"
          : right >= rules.passNeeded
            ? "pass"
            : wrong >= failAt
              ? "fail"
              : probeRight
                ? "pass"
                : "";
    });
    // Probe phase (one E per line on the way down) has no line of five yet: hide the dots until a full line starts.
    const last = hist.at(-1);
    const probe =
      rules.mode === "threshold" &&
      (!last ||
        (last.phase === "probe" &&
          last.answer === last.dir &&
          last.lineIdx !== cur));
    dots.dataset.probe = probe ? "true" : "false";
    const onLine = probe
      ? []
      : hist.filter((e) => e.lineIdx === cur && e.phase === "line");
    dots.replaceChildren(
      ...Array.from({ length: rules.perLine }, (_, k) => {
        const e = onLine[k];
        return h("i", {
          "data-state": e
            ? e.answer === e.dir
              ? "right"
              : "wrong"
            : k === onLine.length
              ? "next"
              : "pending",
        });
      }),
    );
  };
  return { ladder, dots, update };
}
