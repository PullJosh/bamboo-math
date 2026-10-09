import type {
  InputOptions,
  KeyPress,
  Range,
  Selection,
  Strand,
} from "@math-libraries/input";
import {
  editingScenarios,
  scenarios as movementScenarios,
} from "@math-libraries/input/fixtures";

// Every scenario the review page steps through, movement and editing, in one
// shape: each step is a key press and the contents and selection it should
// lead to.

export interface ReviewStep {
  press: KeyPress;
  root: Strand;
  selection: Selection;
  /** The range the selection should have, when the scenario checks it. */
  range?: Range;
}

export interface ReviewScenario {
  id: string;
  groups: string[];
  name: string;
  expression: string;
  root: Strand;
  options?: InputOptions;
  start: Selection;
  steps: ReviewStep[];
  /** Where the scenario is written, for the exported report. */
  kind: "movement" | "editing";
}

export const scenarios: ReviewScenario[] = [
  ...movementScenarios.map(({ steps, ...s }): ReviewScenario => ({
    ...s,
    kind: "movement",
    steps: steps.map(({ key, shift, expected, range }) => ({
      press: { key, shift },
      root: s.root,
      selection: expected,
      range,
    })),
  })),
  ...editingScenarios.map(({ steps, ...s }): ReviewScenario => {
    let root = s.root;
    return {
      ...s,
      kind: "editing",
      steps: steps.map((step) => {
        root = step.root ?? root;
        return { press: step.press, root, selection: step.selection };
      }),
    };
  }),
];

/** Whether two key presses are the same key with the same modifiers. */
export function samePress(a: KeyPress, b: KeyPress): boolean {
  return (
    a.key === b.key &&
    (["shift", "ctrl", "alt", "meta"] as const).every(
      (m) => (a[m] ?? false) === (b[m] ?? false),
    )
  );
}
