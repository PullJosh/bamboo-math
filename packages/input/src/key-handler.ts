import type { KeyEntry, KeyPress } from "./key-press.js";
import type { PreferenceName } from "./preferences.js";
import type { Transaction } from "./transaction.js";

/**
 * A `KeyHandler` says what a math input does when certain keys are pressed,
 * such as `/` making a fraction. Make one with {@link defineKeyHandler}, and
 * give it to an input in the `keyHandlers` of a plugin.
 *
 * When a key is pressed, the input tries its key handlers one at a time, and
 * stops at the first one that does something. Handlers from later plugins are
 * tried first, so a plugin you add after `defaults()` can change what a
 * built-in key does.
 */
export interface KeyHandler {
  /**
   * The keys it responds to, such as `["/"]` or `["Mod+z"]`.
   * {@link defineKeyHandler} describes how to write them. Without this, it's
   * called for every key.
   */
  keys?: readonly KeyEntry[];
  // ADR 0019.
  /**
   * Responds to a key press. It does so by calling methods on `tx`, such as
   * `tx.insert(…)`. If it calls none that do anything, the press goes on to the
   * next key handler.
   *
   * The changes are applied together after the function returns. If it throws,
   * none of them are.
   *
   * @param press - The key that was pressed, and which modifier keys were held.
   * @param tx - The way to read and change the input's contents and selection.
   *   See {@link Transaction}.
   */
  handle(press: KeyPress, tx: Transaction): void;
  // ADR 0022.
  /**
   * How to list the keys on the input's help screen. Without this, they aren't
   * listed.
   */
  help?: KeyHandlerHelp;
  // ADR 0043.
  /**
   * Whether it also works while the user is editing the math as text, such as
   * LaTeX. Most keys should be left to the text field then. The function still
   * changes the math itself, not the text. Defaults to `false`.
   */
  inTextModes?: boolean;
}

/** Says how a key handler is listed on the help screen, next to its keys. */
export interface KeyHandlerHelp {
  /** What the keys do, such as "Read all". */
  name: string;
  /**
   * The heading to list it under, such as the built-in `"Editing"`, or one of
   * your own.
   */
  section?:
    | "Editing"
    | "Moving"
    | "Structures"
    | "Preferences"
    | "Review"
    | (string & {});
  /**
   * The user preference that the keys change, if they change one. The keys
   * aren't listed in an input that allows only one value for it, since they'd
   * do nothing there.
   */
  preference?: PreferenceName;
}

function isEntryList(
  keys: KeyEntry | readonly KeyEntry[],
): keys is readonly KeyEntry[] {
  return Array.isArray(keys);
}

/**
 * Creates a key handler, which says what a math input does when a key is
 * pressed. Use one to add a keyboard shortcut, or to change what a built-in key
 * does.
 *
 * To use it in an input, add it to the `keyHandlers` of a plugin, as in the
 * example. Put your plugin after `defaults()`, and yours is tried before the
 * built-in ones.
 *
 * To replace typed text such as `sqrt`, rather than respond to a single key,
 * use {@link defineShorthand}.
 *
 * @param definition - Which keys to respond to, and what to do.
 *
 * @returns The key handler, ready for a plugin's `keyHandlers`.
 *
 * @example
 * ```ts
 * import {
 *   defaults,
 *   defineKeyHandler,
 *   definePlugin,
 * } from "@bamboo-math/input";
 * import { bead, char } from "@bamboo-math/strands";
 *
 * const insertPi = defineKeyHandler({
 *   keys: "Alt+KeyP",
 *   handle: (_press, tx) => tx.insert([bead(char, { value: "π" })]),
 *   help: { name: "Insert pi", section: "Editing" },
 * });
 *
 * const piKey = definePlugin("acme/pi-key", () => ({
 *   keyHandlers: [insertPi],
 * }));
 *
 * const plugins = [defaults(), piKey()];
 * ```
 */
export function defineKeyHandler(definition: {
  /**
   * The key to respond to, or a list of them. Write a key as the browser's
   * `KeyboardEvent.key` names it, with any modifiers in front: `"/"`,
   * `"Shift+ArrowLeft"` or `"Mod+z"`.
   *
   * - `Mod` is Cmd on a Mac and Ctrl everywhere else. The other modifiers are
   *   `Shift`, `Ctrl`, `Alt` and `Meta`.
   * - The modifiers must match exactly, so `"Mod+z"` doesn't respond to Shift
   *   being held as well. A single character with no `Ctrl`, `Meta` or `Mod` is
   *   more forgiving: `"^"` works however the user's keyboard types it.
   * - Letters match in either case.
   * - To give a Mac different keys, use an object:
   *   `{ key: "Ctrl+ArrowRight", mac: "Alt+ArrowRight" }`.
   * - To go by a key's place on the keyboard, use its `KeyboardEvent.code`, as
   *   in `"Alt+Shift+KeyR"`. This is safer with `Alt`, because Option changes
   *   which character a key types on a Mac.
   *
   * Without this, the function is called for every key.
   */
  keys?: KeyEntry | readonly KeyEntry[];
  /**
   * What to do when the key is pressed. The function receives the key press and
   * a {@link Transaction}, usually called `tx`, which has methods for changing
   * the input, such as `tx.insert(…)`. If you don't call any that do something,
   * the input goes on to the next key handler for that key.
   */
  handle: KeyHandler["handle"];
  /**
   * How to list the keys on the input's help screen. Without this, they aren't
   * listed.
   */
  help?: KeyHandlerHelp;
  /**
   * Whether the keys also work while the user is editing the math as text, such
   * as LaTeX. Most keys should be left to the text field then, so this defaults
   * to `false`.
   */
  inTextModes?: boolean;
}): KeyHandler {
  const { keys, handle, help, inTextModes } = definition;
  return {
    keys: keys === undefined || isEntryList(keys) ? keys : [keys],
    handle,
    ...(help && { help }),
    ...(inTextModes && { inTextModes }),
  };
}
