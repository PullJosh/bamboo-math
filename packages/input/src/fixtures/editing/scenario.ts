import type { Platform } from "../../config.js";
import type { KeyPress } from "../../key-press.js";
import type { Preferences } from "../../preferences.js";
import type { Selection } from "../../selection.js";
import type { ExpectedAnnouncement } from "../scenarios.js";
import type { Strand } from "@math-libraries/strands";

/**
 * A key press as a scenario writes it: a `KeyPress`, or one with `mod` held,
 * which is Meta (Cmd) on a Mac and Ctrl elsewhere, as `Mod` is in a key
 * handler's keys, or with `chunk` held, the platform's modifier for moving by
 * word that the chunk keys use: Option on a Mac and Ctrl elsewhere.
 * `keyPressOn` turns it into the press for one platform.
 */
export interface StepPress extends KeyPress {
  mod?: boolean;
  chunk?: boolean;
}

/**
 * The key press a step makes on a platform, with `mod` made Meta or Ctrl, and
 * `chunk` Alt or Ctrl.
 */
export function keyPressOn(press: StepPress, platform: Platform): KeyPress {
  const { mod, chunk, ...rest } = press;
  const mac = platform === "mac";
  return {
    ...rest,
    ...(mod && (mac ? { meta: true } : { ctrl: true })),
    ...(chunk && (mac ? { alt: true } : { ctrl: true })),
  };
}

/** A key press and the contents and selection it should lead to. */
export interface EditingStep {
  press: StepPress;
  /** The contents after the press. Omitted when the press leaves them alone. */
  root?: Strand;
  selection: Selection;
  /** What the press announces, when checked. */
  announcement?: ExpectedEditAnnouncement;
}

/**
 * What an editing step should announce: the same on each platform, or one
 * for each, where `null` is nothing at all.
 */
export type ExpectedEditAnnouncement =
  ExpectedAnnouncement | Record<Platform, ExpectedAnnouncement>;

/**
 * What typing a character says: the character off Windows, and nothing on
 * Windows, whose screen readers already echo it (ADR 0015).
 */
export function typed(
  announcement: ExpectedAnnouncement,
): ExpectedEditAnnouncement {
  return { mac: announcement, windows: null, other: announcement };
}

/** What an editing step's expected announcement says on a platform. */
export function expectedOn(
  expected: ExpectedEditAnnouncement,
  platform: Platform,
): ExpectedAnnouncement {
  return expected !== null && typeof expected === "object" && "mac" in expected
    ? expected[platform]
    : expected;
}

/**
 * An edit to check: contents, a starting selection, and a chain of key
 * presses, each with the contents and selection it should lead to. Every
 * press must be handled. Run as a test through `handleKeyPress` with the
 * built-in key handlers, on each platform unless it sets one, and in
 * the playground as a demo to follow by hand.
 */
export interface EditingScenario {
  /** Unique: the groups and name joined. */
  id: string;
  /** The enclosing groups, outermost first. */
  groups: string[];
  name: string;
  /** The starting contents written out, for reading without a renderer. */
  expression: string;
  root: Strand;
  /** The platform to run on, if only one. By default, each platform. */
  platform?: Platform;
  /** The user preferences to edit with, each left out its default. */
  preferences?: Partial<Preferences>;
  start: Selection;
  steps: EditingStep[];
  /**
   * What focusing the input at the start says, when checked: the whole
   * contents read aloud.
   */
  focus?: ExpectedAnnouncement;
  /**
   * Whether the screen reader suite runs it on NVDA and VoiceOver as well
   * (#79). Only a small set covering each first-class behavior is marked.
   */
  screenReader?: boolean;
}

/** An editing scenario as written, before its id is worked out. */
export type EditingDraft = Omit<EditingScenario, "id" | "groups"> & {
  groups?: string[];
};

/** Puts drafts in a group, outside any groups they're already in. */
export function editingGroup(
  name: string,
  drafts: EditingDraft[],
): EditingDraft[] {
  return drafts.map((d) => ({ ...d, groups: [name, ...(d.groups ?? [])] }));
}

/**
 * A step: a key press, written as just its key when no modifiers are held,
 * and what it should lead to.
 */
export function press(
  key: string | StepPress,
  expected: {
    root?: Strand;
    selection: Selection;
    announcement?: ExpectedEditAnnouncement;
  },
): EditingStep {
  return { press: typeof key === "string" ? { key } : key, ...expected };
}
