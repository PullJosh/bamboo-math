import type { BeadType } from "./bead-type.js";
import type { InputConfig } from "./config.js";
import type { KeyPress } from "./key-press.js";
import type { InputState } from "./state.js";

/** What a key handler's `handle` gets besides the key press and state. */
export interface KeyHandlerContext {
  /** The input's config, including its editing options. */
  config: InputConfig;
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
  /**
   * Makes an edit in response to a key press, returning the new state, or
   * returns `undefined` to ignore the press.
   */
  handle(
    press: KeyPress,
    state: InputState,
    ctx: KeyHandlerContext,
  ): InputState | undefined;
}

/** Defines a key handler. `keys` may be a single string or a list. */
export function defineKeyHandler(definition: {
  name: string;
  keys?: string | readonly string[];
  beadTypes: readonly BeadType[];
  handle: KeyHandler["handle"];
}): KeyHandler {
  const { keys } = definition;
  return {
    ...definition,
    keys: typeof keys === "string" ? [keys] : keys,
  };
}
