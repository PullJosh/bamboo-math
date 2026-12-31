import type { Input } from "@bamboo-math/input/dom";

/**
 * Describes one command in a math input's right-click menu, such as "Undo". You
 * write these to add commands of your own, in the `groups` option of
 * `contextMenu`.
 *
 * The shortest way to make one is with a `name`, a `label` and the `keys` that
 * already do the job in the input. For anything else, give it a `run` function.
 *
 * @example
 * ```ts
 * import type { MenuItem } from "@bamboo-math/context-menu";
 * import { latex } from "@bamboo-math/latex";
 *
 * // Does what typing "/" does.
 * const fraction: MenuItem = { name: "fraction", label: "Fraction", keys: "/" };
 *
 * // Runs a function of yours.
 * const copyLatex: MenuItem = {
 *   name: "copy-latex",
 *   label: "Copy LaTeX",
 *   run: (input) => {
 *     void navigator.clipboard.writeText(latex().write(input.value).result);
 *   },
 * };
 * ```
 */
export interface MenuItem {
  /**
   * A name for the item in code, unique in its menu, such as `"undo"`. To style
   * one item, select on it with `[data-item="undo"]`.
   */
  name: string;
  /** The text the user sees, such as "Undo". */
  label: string;
  /**
   * The keyboard shortcut that does the same thing. It's shown beside the item
   * and read out by screen readers. If the item has no `run`, choosing it
   * presses these keys in the input.
   *
   * Write it as `"Mod+z"`, where `Mod` is Command on a Mac and Ctrl elsewhere.
   * For a different shortcut on a Mac, write
   * `{ key: "Ctrl+y", mac: "Mod+Shift+z" }`.
   *
   * Showing a shortcut doesn't create it: the input has to handle the keys
   * already, or you can add them with `defineKeyHandler`. Not everyone can open
   * the menu, so whatever an item does should have another way to do it, and a
   * shortcut is the usual one.
   */
  keys?: string | { key: string; mac?: string };
  /**
   * Does the item's job when the user chooses it. By then the menu has closed
   * and focus is back on the input, which is passed in. Leave this out for an
   * item that only needs to press its `keys`.
   *
   * If it edits the math, set `disabled` to `input.readOnly`. Changes made from
   * code, such as with `input.act`, work even in a read-only input. Pressing
   * `keys` never changes one.
   */
  run?: (input: Input) => void;
  /**
   * Whether the item can't be chosen right now. It's still shown, dimmed, and
   * screen readers still find it.
   *
   * If you leave this out, an item with only `keys` is disabled when pressing
   * them would do nothing, and an item with `run` is never disabled.
   */
  disabled?: boolean;
  /**
   * Makes the item a choice that can be on or off, and says which it is now.
   * `true` shows a tick. On its own the item is a checkbox. If it's one of
   * several choices where only one can be on, set `radio` too. Leave this out
   * for an ordinary command.
   */
  checked?: boolean;
  /**
   * Whether the item is one of a group's choices, only one of which can be on,
   * such as the editing modes. It only matters for an item with `checked`.
   */
  radio?: boolean;
}

/**
 * Describes a section of a math input's right-click menu: some related items,
 * with a line between them and the next section. The `groups` option of
 * `contextMenu` gives you the default ones, and takes the ones you want to
 * show.
 */
export interface MenuGroup {
  /**
   * A name for the group in code, unique in its menu, such as `"clipboard"`. To
   * style one group, select on it with `[data-group="clipboard"]`.
   */
  name: string;
  /** A heading to show above the items. There's none if you leave this out. */
  label?: string;
  /**
   * A keyboard shortcut that belongs to the whole group, such as one that goes
   * from each choice to the next. It's shown beside the heading, so it needs a
   * `label`. Write it as you would an item's `keys`.
   */
  keys?: MenuItem["keys"];
  /** The commands in the group, in order. A group with none isn't shown. */
  items: readonly MenuItem[];
}

/**
 * The options you can give `contextMenu`, to change what's in the right-click
 * menu or what screen readers call it. They're all optional.
 */
export interface ContextMenuOptions {
  /**
   * What screen readers call the menu. Change it to translate it, or to say
   * which input it's for.
   *
   * @defaultValue `"Math input menu"`
   */
  label?: string;
  /**
   * Decides what's in the menu. Your function is given the default groups and
   * returns the ones to show, so you can add to them, remove some or replace
   * them all. It's called each time the menu opens, with the input as it is
   * then. If it returns no items, the browser's own menu opens instead.
   *
   * These are the default groups and the names of their items. An item is only
   * there if it works in the input.
   *
   * - `"history"`: `"undo"` and `"redo"`
   * - `"clipboard"`: `"cut"`, `"copy"`, `"copy-as"` (for a format with another
   *   way to write it, such as Nemeth braille as Braille ASCII), `"paste"` and
   *   `"select-all"`
   * - `"editing-modes"`: the ways to edit the math, such as `"latex"`, by the
   *   mode's name
   * - `"help"`: `"help"`
   *
   * @example
   * ```ts
   * import { contextMenu } from "@bamboo-math/context-menu";
   *
   * // Adds a group at the top, and leaves out the editing modes.
   * const menu = contextMenu({
   *   groups: (defaults) => [
   *     {
   *       name: "insert",
   *       label: "Insert",
   *       items: [{ name: "fraction", label: "Fraction", keys: "/" }],
   *     },
   *     ...defaults.filter(({ name }) => name !== "editing-modes"),
   *   ],
   * });
   * ```
   */
  groups?: (
    defaults: readonly MenuGroup[],
    input: Input,
  ) => readonly MenuGroup[];
}

/** The options you can give `openContextMenu`, to say where the menu opens. */
export interface OpenMenuOptions {
  /**
   * The element to open the menu next to, such as the button that opens it. If
   * the user closes the menu without choosing anything, focus goes back to this
   * element. Defaults to the input's caret, with focus going back to the input.
   */
  beside?: HTMLElement;
}
