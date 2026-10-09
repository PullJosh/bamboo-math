import type { BeadType } from "./bead-type.js";
import type { InputConfig } from "./config.js";
import type { EditHelpers } from "./edit-helpers.js";
import type { KeyPress } from "./key-press.js";
import type { InputState } from "./state.js";

/** What a key handler's `handle` gets besides the key press and state. */
export interface KeyHandlerContext {
  /** The input's config, including its editing options. */
  config: InputConfig;
  /**
   * The exported edit helpers, such as `insert`, `deleteRange` and `wrap`,
   * to build edits from.
   */
  edit: EditHelpers;
}

/**
 * How an edit is recorded in the undo history:
 *
 * - `"own-step"`: the edit is an undo step of its own.
 * - `"merge-typing"`: the edit is typing. It merges into the latest undo step
 *   if that step was typing too and nothing has changed since, as when
 *   another character is typed straight after; otherwise it starts a new
 *   undo step. Any other key press handled in between, even a move that
 *   comes back to the same place, ends the run of typing.
 * - `"none"`: nothing is recorded, and the history is whatever the edit's
 *   state holds, except that a run of typing ends. Moves use it, and so do
 *   undo and redo, which change the history themselves.
 *
 * Any edit that is recorded clears what there was to redo.
 */
export type UndoSetting = "merge-typing" | "own-step" | "none";

/** An edit, with settings that override the key handler's for this edit. */
export interface EditResult {
  state: InputState;
  /** Overrides the key handler's `undo` for this edit. */
  undo?: UndoSetting;
  /** Overrides the key handler's `shorthands` for this edit. */
  shorthands?: boolean;
}

/**
 * A definition that looks at a key press and either ignores it or makes an
 * edit. An input has an ordered list of key handlers, and the first one that
 * doesn't ignore a key press handles it.
 */
export interface KeyHandler {
  /** Unique among the input's key handlers. Filter by it to remove one. */
  name: string;
  /**
   * The keys the key handler listens to, such as `"/"` or `"Mod+z"`, where
   * `Mod` is Meta on a Mac and Ctrl elsewhere. Exactly the modifiers written
   * must be held, except that a single-character key written without Ctrl,
   * Meta or Mod also matches with modifiers that only change the character
   * typed (Shift, Alt, AltGr). Letters match either case. When
   * omitted, the key handler sees every key press.
   */
  keys?: readonly string[];
  /** The bead types the key handler may create. Each must be in the config. */
  beadTypes: readonly BeadType[];
  /** How the key handler's edits are recorded in the undo history. */
  undo: UndoSetting;
  /**
   * Whether shorthands are checked after the key handler's edits, when the
   * edit leaves a newly inserted bead just before the caret. When omitted,
   * they are whenever the edit's undo setting isn't `"none"`, so moves, undo
   * and redo never trigger a shorthand.
   */
  shorthands?: boolean;
  /**
   * Makes an edit in response to a key press, returning the new state, or an
   * `EditResult` to override the key handler's settings for this one edit.
   * Returns `undefined` to ignore the press.
   */
  handle(
    press: KeyPress,
    state: InputState,
    ctx: KeyHandlerContext,
  ): InputState | EditResult | undefined;
}

/**
 * Defines a key handler. `keys` may be a single string or a list, and `undo`
 * defaults to `"own-step"`.
 */
export function defineKeyHandler(definition: {
  name: string;
  keys?: string | readonly string[];
  beadTypes: readonly BeadType[];
  undo?: UndoSetting;
  shorthands?: boolean;
  handle: KeyHandler["handle"];
}): KeyHandler {
  const { keys, undo = "own-step" } = definition;
  return {
    ...definition,
    keys: typeof keys === "string" ? [keys] : keys,
    undo,
  };
}
