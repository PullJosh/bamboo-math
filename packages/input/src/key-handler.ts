import type { KeyPress } from "./key-press.js";
import type { Transaction } from "./transaction.js";

/**
 * A definition that looks at a key press and either ignores it or takes
 * actions on the input in a transaction. An input has an ordered list of key
 * handlers, and the first one that takes an action handles the press. Key
 * handlers have no names: to remove a built-in, filter it out by reference.
 */
export interface KeyHandler {
  /**
   * The keys the key handler listens to, such as `"/"` or `"Mod+z"`, where
   * `Mod` is Meta on a Mac and Ctrl elsewhere. Exactly the modifiers written
   * must be held, except that a single-character key written without Ctrl,
   * Meta or Mod also matches with modifiers that only change the character
   * typed (Shift, Alt, AltGr). Letters match either case. When
   * omitted, the key handler sees every key press.
   */
  keys?: readonly string[];
  /**
   * Responds to a key press by taking actions in the transaction, such as
   * `tx.insert(…)` or `tx.select(…)` (ADR 0019). Taking no action ignores the
   * press, and the next key handler gets it. Nothing is applied until the
   * key handler returns, and nothing at all if it throws.
   */
  handle(press: KeyPress, tx: Transaction): void;
}

/** Defines a key handler. `keys` may be a single string or a list. */
export function defineKeyHandler(definition: {
  keys?: string | readonly string[];
  handle: KeyHandler["handle"];
}): KeyHandler {
  const { keys, handle } = definition;
  return {
    keys: typeof keys === "string" ? [keys] : keys,
    handle,
  };
}
