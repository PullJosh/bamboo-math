import type {
  KeyPress,
  Platform,
  Preferences,
  Range,
  Selection,
} from "@math-libraries/input";
import type { Strand } from "@math-libraries/strands";
import {
  editingScenarios,
  scenarios as movementScenarios,
  keyPressOn,
  type ExpectedAnnouncement,
  type ExpectedEditAnnouncement,
} from "@math-libraries/input/fixtures";
import { platform } from "./keys.js";

// Every scenario the review page steps through, movement and editing, in one
// shape: each step is a key press and the contents and selection it should
// lead to.

export interface ReviewStep {
  press: KeyPress;
  root: Strand;
  selection: Selection;
  /** The range the selection should have, when the scenario checks it. */
  range?: Range;
  /** What the press should announce, when the scenario checks it. */
  announcement?: ExpectedEditAnnouncement;
}

export interface ReviewScenario {
  id: string;
  groups: string[];
  name: string;
  expression: string;
  root: Strand;
  platform?: Platform;
  preferences?: Partial<Preferences>;
  start: Selection;
  steps: ReviewStep[];
  /** What focusing the input at the start should say, when checked. */
  focus?: ExpectedAnnouncement;
  /** Where the scenario is written, for the exported report. */
  kind: "movement" | "editing";
}

export const scenarios: ReviewScenario[] = [
  ...movementScenarios.map(({ steps, ...s }): ReviewScenario => ({
    ...s,
    kind: "movement",
    steps: steps.map(({ key, shift, expected, range, announcement }) => ({
      press: { key, shift },
      root: s.root,
      selection: expected,
      range,
      announcement,
    })),
  })),
  ...editingScenarios.map(({ steps, ...s }): ReviewScenario => {
    let root = s.root;
    return {
      ...s,
      kind: "editing",
      steps: steps.map((step) => {
        root = step.root ?? root;
        return {
          press: keyPressOn(step.press, s.platform ?? platform),
          root,
          selection: step.selection,
          announcement: step.announcement,
        };
      }),
    };
  }),
];

/**
 * Whether a key press is the one a step asks for. A key that types a
 * character ignores Shift, since it picks the character: ( is Shift+9 on most
 * keyboards, whether or not a scenario writes the Shift. A shortcut, with Ctrl
 * or Meta, checks Shift but not the letter's case, which Shift changes with
 * Ctrl but not with Cmd on a Mac.
 */
export function samePress(a: KeyPress, b: KeyPress): boolean {
  const shortcut = (b.ctrl ?? false) || (b.meta ?? false);
  const character = [...b.key].length === 1 && !shortcut;
  const sameKey = shortcut
    ? a.key.toLowerCase() === b.key.toLowerCase()
    : a.key === b.key;
  return (
    sameKey &&
    (["shift", "ctrl", "alt", "meta"] as const).every(
      (m) =>
        (m === "shift" && character) || (a[m] ?? false) === (b[m] ?? false),
    )
  );
}
