import type { KeyEntry, KeyPress } from "./key-press.js";
import type { PreferenceName } from "./preferences.js";
import type { Transaction } from "./transaction.js";

/**
 * Responds to key presses by taking actions in a
 * transaction, or ignores them. Make one with {@link defineKeyHandler}.
 *
 * An input tries its key handlers in priority order, and the first that
 * takes an action handles the press. Key handlers have no names, so to
 * remove a built-in one, filter it out of the list by reference.
 */
export interface KeyHandler {
  /**
   * The keys this key handler listens to. It's only
   * called for a press that matches one of them. Left out, it's called for
   * every key press.
   */
  keys?: readonly KeyEntry[];
  // ADR 0019.
  /**
   * Responds to a key press by taking actions on
   * `tx`, such as `tx.insert(…)`. Taking no action ignores the press and
   * passes it on to the next key handler. The actions are applied together
   * after it returns, and not at all if it throws.
   */
  handle(press: KeyPress, tx: Transaction): void;
  // ADR 0022.
  /**
   * How the key handler is listed on the help
   * screen. Left out, it isn't listed.
   */
  help?: KeyHandlerHelp;
  // ADR 0043.
  /**
   * Whether the key handler also works in a text mode, such as LaTeX, where
   * the user edits text and every other key belongs to the text field. Its
   * transaction still acts on the contents, not on the text. Defaults to
   * `false`.
   */
  inTextModes?: boolean;
}

/**
 * How a key handler is listed on the help screen,
 * next to its keys.
 */
export interface KeyHandlerHelp {
  /**
   * What the key handler does, as the help screen
   * shows it, such as "Read all".
   */
  name: string;
  /**
   * The help screen section to list it in, such as
   * the built-in `"Editing"`, or a name of your own.
   */
  section?:
    | "Editing"
    | "Moving"
    | "Structures"
    | "Preferences"
    | "Review"
    | (string & {});
  /**
   * The user preference the key handler changes. It isn't listed in an input
   * that allows only one value for it, where there's nothing to change.
   */
  preference?: PreferenceName;
}

function isEntryList(
  keys: KeyEntry | readonly KeyEntry[],
): keys is readonly KeyEntry[] {
  return Array.isArray(keys);
}

/**
 * Defines a key handler. `keys` can be one
 * {@link KeyEntry} or a list of them.
 *
 * @example
 * ```ts
 * import { defineKeyHandler } from "@bamboo-math/input";
 * import { bead, char } from "@bamboo-math/strands";
 *
 * const insertPi = defineKeyHandler({
 *   keys: "Alt+p",
 *   handle: (_, tx) => tx.insert([bead(char, { value: "π" })]),
 *   help: { name: "Insert pi" },
 * });
 * ```
 */
export function defineKeyHandler(definition: {
  keys?: KeyEntry | readonly KeyEntry[];
  handle: KeyHandler["handle"];
  help?: KeyHandlerHelp;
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
