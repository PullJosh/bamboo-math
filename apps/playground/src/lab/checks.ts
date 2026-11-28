// The screen reader lab's checks: the Scenarios with expected announcements,
// as a person runs them by ear (#109). The `screenReader: true` ones, which
// CI also runs on NVDA and VoiceOver, come first.

import {
  keysLabel,
  keysSpoken,
  type Platform,
  type Preferences,
  type Selection,
  type ShortcutKeys,
  type Verbosity,
} from "@math-libraries/input";
import { type Strand } from "@math-libraries/strands";
import {
  editingScenarios,
  expectedOn,
  keyPressOn,
  scenarios,
  type ExpectedAnnouncement,
  type ExpectedEditAnnouncement,
  type StepPress,
} from "@math-libraries/input/fixtures";

/** A key press in a check, and what it should say, if checked. */
export interface LabStep {
  press: StepPress;
  /** Left out when the step isn't checked. */
  announcement?: ExpectedEditAnnouncement;
}

/** One Scenario, as the lab runs it. */
export interface LabCheck {
  /** The Scenario's id. */
  id: string;
  groups: string[];
  name: string;
  expression: string;
  root: Strand;
  start: Selection;
  /** The preferences it's written for, each left out its default. */
  preferences?: Partial<Preferences>;
  /** The only platform it's written for, if any. */
  platform?: Platform;
  /** Whether CI runs it on screen readers too. */
  screenReader: boolean;
  /** What starting it (focusing the input) should say, if checked. */
  focus?: ExpectedAnnouncement;
  steps: LabStep[];
}

const checked = (check: LabCheck) =>
  check.focus !== undefined ||
  check.steps.some((step) => step.announcement !== undefined);

const all: LabCheck[] = [
  ...scenarios.map(({ steps, screenReader, ...scenario }): LabCheck => ({
    ...scenario,
    screenReader: screenReader ?? false,
    steps: steps.map(({ key, shift, announcement }) => ({
      press: { key, code: key, ...(shift && { shift }) },
      ...(announcement !== undefined && { announcement }),
    })),
  })),
  ...editingScenarios.map(({ steps, screenReader, ...scenario }): LabCheck => ({
    ...scenario,
    screenReader: screenReader ?? false,
    steps: steps.map(({ press, announcement }) => ({
      press,
      ...(announcement !== undefined && { announcement }),
    })),
  })),
].filter(checked);

/** Every check, the ones CI runs on screen readers first. */
export const labChecks: LabCheck[] = [
  ...all.filter((check) => check.screenReader),
  ...all.filter((check) => !check.screenReader),
];

/** The check for a Scenario id, if it has one. */
export function findCheck(id: string): LabCheck | undefined {
  return labChecks.find((check) => check.id === id);
}

/**
 * What a step or focus should say on a platform at a verbosity: the words,
 * `null` for nothing at all, or `undefined` when it isn't checked.
 */
export function expectedText(
  expected: ExpectedEditAnnouncement | undefined,
  platform: Platform,
  verbosity: Verbosity,
): string | null | undefined {
  if (expected === undefined) return undefined;
  const resolved = expectedOn(expected, platform);
  if (resolved === null || typeof resolved === "string") return resolved;
  const { verbose, brief = verbose, superbrief = brief } = resolved;
  return { verbose, brief, superbrief }[verbosity];
}

/**
 * The keys a step presses on a platform, as the help screen names them: a
 * label to show ("⌥⇧W", "Alt+Shift+W") and the words to say ("Option Shift
 * W").
 */
export function stepKeys(
  press: StepPress,
  platform: Platform,
): { label: string; spoken: string } {
  const resolved = keyPressOn(press, platform);
  const modifiers = (["ctrl", "alt", "shift", "meta"] as const).filter(
    (modifier) => resolved[modifier],
  );
  const shortcut = resolved.ctrl || resolved.alt || resolved.meta;
  const physical = /^Key([A-Z])$/.exec(resolved.code ?? "")?.[1];
  const character = [...resolved.key].length === 1;
  const key =
    physical ??
    (shortcut && character ? resolved.key.toUpperCase() : resolved.key);
  // A typed character is just the character, Shift and all.
  const keys: ShortcutKeys = {
    key,
    modifiers: shortcut || !character ? modifiers : [],
    platform,
  };
  return { label: keysLabel(keys), spoken: keysSpoken(keys) };
}
