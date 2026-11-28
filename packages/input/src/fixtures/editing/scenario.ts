import type { Platform } from "../../config.js";
import type { KeyPress } from "../../key-press.js";
import type { Preferences } from "../../preferences.js";
import type { Selection } from "../../selection.js";
import type { ExpectedAnnouncement } from "../scenarios.js";
import type { Strand } from "@math-libraries/strands";

/**
 * AI-GENERATED DESCRIPTION: A key press as an editing scenario writes it,
 * which can name a modifier by its role instead of by its key, so that one
 * scenario runs on every platform. {@link keyPressOn} turns it into the
 * key press for one platform.
 */
export interface StepPress extends KeyPress {
  /**
   * AI-GENERATED DESCRIPTION: Whether the platform's `Mod` key is held, as
   * `Mod` in a key handler's keys means: Meta (Cmd) on a Mac, Ctrl
   * elsewhere.
   */
  mod?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Whether the modifier the chunk keys use is
   * held, the one for moving by word: Alt (Option) on a Mac, Ctrl
   * elsewhere.
   */
  chunk?: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: The key press a {@link StepPress} stands for on
 * `platform`. `mod` becomes Meta on a Mac and Ctrl elsewhere, and `chunk`
 * becomes Alt on a Mac and Ctrl elsewhere.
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

/**
 * AI-GENERATED DESCRIPTION: One step of an {@link EditingScenario}: a key
 * press and the state it should lead to.
 */
export interface EditingStep {
  /** AI-GENERATED DESCRIPTION: The key press. */
  press: StepPress;
  /**
   * AI-GENERATED DESCRIPTION: The contents after the press. Left out when
   * the press doesn't change them.
   */
  root?: Strand;
  /** AI-GENERATED DESCRIPTION: The selection after the press. */
  selection: Selection;
  /**
   * AI-GENERATED DESCRIPTION: What the press should announce. Left out when
   * the announcement isn't checked.
   */
  announcement?: ExpectedEditAnnouncement;
}

/**
 * AI-GENERATED DESCRIPTION: What an editing step should announce: either the
 * same {@link ExpectedAnnouncement} on every platform, or one for each
 * platform. {@link expectedOn} picks the one for a platform.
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

/**
 * AI-GENERATED DESCRIPTION: The announcement an editing step should make on
 * `platform`, from an expectation that may give one for each platform.
 */
export function expectedOn(
  expected: ExpectedEditAnnouncement,
  platform: Platform,
): ExpectedAnnouncement {
  return expected !== null && typeof expected === "object" && "mac" in expected
    ? expected[platform]
    : expected;
}

/**
 * AI-GENERATED DESCRIPTION: An edit to check: starting contents and
 * selection, and a series of key presses, each with the contents, selection
 * and announcement it should lead to.
 *
 * Every press must be handled by a key handler. The input's tests run each
 * scenario through `handleKeyPress` with the built-in key handlers, on every
 * platform unless the scenario names one, and the playground shows it as a
 * demo to follow by hand.
 */
export interface EditingScenario {
  /**
   * AI-GENERATED DESCRIPTION: A unique id: the groups and the name joined
   * with " › ".
   */
  id: string;
  /**
   * AI-GENERATED DESCRIPTION: The groups the scenario is in, outermost first,
   * such as `["Chunk keys", "Moving"]`.
   */
  groups: string[];
  /** AI-GENERATED DESCRIPTION: What the scenario checks. */
  name: string;
  /**
   * AI-GENERATED DESCRIPTION: The starting contents written out as text, for
   * reading the scenario without drawing it.
   */
  expression: string;
  /** AI-GENERATED DESCRIPTION: The starting contents, as a root strand. */
  root: Strand;
  /**
   * AI-GENERATED DESCRIPTION: The only platform to run the scenario on. Left
   * out, it runs on every platform.
   */
  platform?: Platform;
  /**
   * AI-GENERATED DESCRIPTION: The user preferences to edit with. Each one
   * left out has its default value.
   */
  preferences?: Partial<Preferences>;
  /** AI-GENERATED DESCRIPTION: The starting selection. */
  start: Selection;
  /** AI-GENERATED DESCRIPTION: The key presses, in order. */
  steps: EditingStep[];
  /**
   * AI-GENERATED DESCRIPTION: What focusing the input at the start should
   * announce, which is the whole contents read aloud. Left out when it isn't
   * checked.
   */
  focus?: ExpectedAnnouncement;
  // Issue #79.
  /**
   * AI-GENERATED DESCRIPTION: Whether the screen reader suite also runs the
   * scenario on NVDA and VoiceOver. Only a small set, one for each main
   * behavior, is marked.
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
