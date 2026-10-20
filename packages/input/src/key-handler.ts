import type { KeyEntry, KeyPress } from "./key-press.js";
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
   * typed (Shift, Alt, AltGr). Letters match either case. A key can also be
   * the physical key, named as in `KeyboardEvent.code`, as in
   * `"Alt+Shift+KeyR"`, and an entry can give other keys for a Mac, as in
   * `{ key: "Ctrl+ArrowRight", mac: "Alt+ArrowRight" }`. When omitted, the
   * key handler sees every key press.
   */
  keys?: readonly KeyEntry[];
  /**
   * Responds to a key press by taking actions in the transaction, such as
   * `tx.insert(…)` or `tx.select(…)` (ADR 0019). Taking no action ignores the
   * press, and the next key handler gets it. Nothing is applied until the
   * key handler returns, and nothing at all if it throws.
   */
  handle(press: KeyPress, tx: Transaction): void;
  /**
   * How the key handler describes itself for the help screen (ADR 0022):
   * the name it's listed under, and its section. The review commands are in
   * the section `"Review"`, whose keys the input lists in
   * `aria-keyshortcuts`.
   */
  help?: KeyHandlerHelp;
}

/** How a key handler describes itself for the help screen. */
export interface KeyHandlerHelp {
  /** What the key handler does, as the help screen lists it: "Read all". */
  name: string;
  /** The section of the help screen it's listed in. */
  section?: string;
}

function isEntryList(
  keys: KeyEntry | readonly KeyEntry[],
): keys is readonly KeyEntry[] {
  return Array.isArray(keys);
}

/** Defines a key handler. `keys` may be a single key entry or a list. */
export function defineKeyHandler(definition: {
  keys?: KeyEntry | readonly KeyEntry[];
  handle: KeyHandler["handle"];
  help?: KeyHandlerHelp;
}): KeyHandler {
  const { keys, handle, help } = definition;
  return {
    keys: keys === undefined || isEntryList(keys) ? keys : [keys],
    handle,
    ...(help && { help }),
  };
}
