import type { Input } from "@bamboo-math/input/dom";

/** One command in the menu. */
export interface MenuItem {
  /**
   * A name for the item, unique in its menu, such as `"undo"`. The item's
   * element has it as `data-item`, for styling.
   */
  name: string;
  /** What the item says, such as "Undo". */
  label: string;
  /**
   * Keys that do the same as the item, shown beside it and told to screen
   * readers. They're written as a key handler's `keys` are, such as `"Mod+z"`,
   * or `{ key: "Ctrl+y", mac: "Mod+Shift+z" }` for other keys on a Mac.
   *
   * Not everyone can open the menu, so whatever an item does should have
   * another way to it, and keys are the usual one.
   */
  keys?: string | { key: string; mac?: string };
  /**
   * Does what the item is for. The menu has closed by then, and focus is back
   * on the input. Left out, choosing the item presses its `keys` in the input,
   * so an item for a key handler needs nothing more.
   *
   * `input.act` changes even a read-only input, so an item that edits with it
   * should be `disabled` while `input.readOnly` is `true`. Pressed keys never
   * do.
   */
  run?: (input: Input) => void;
  /**
   * Whether the item can't be chosen now. It's still shown, dimmed, and read by
   * screen readers. Left out, an item with only `keys` is disabled when
   * pressing them would do nothing, and any other isn't.
   */
  disabled?: boolean;
  /**
   * For an item that's a choice, whether it's chosen. It's then a checkbox,
   * or with `radio` one of its group's choices, of which one is chosen.
   */
  checked?: boolean;
  /** Whether an item with `checked` is one of several to choose from. */
  radio?: boolean;
}

/** Items that belong together, set apart from the menu's others. */
export interface MenuGroup {
  /**
   * A name for the group, unique in its menu, such as `"clipboard"`. The
   * group's element has it as `data-group`, for styling.
   */
  name: string;
  /** A heading shown over the group. Left out, it has none. */
  label?: string;
  /**
   * Keys that belong to the group and to none of its items, such as those that
   * go from one choice to the next. They're shown beside the `label`, and
   * written as an item's are.
   */
  keys?: MenuItem["keys"];
  /** The items, in order. A group with none isn't shown. */
  items: readonly MenuItem[];
}

/** The options `contextMenu` takes, all of them optional. */
export interface ContextMenuOptions {
  /**
   * The menu's name for screen readers.
   *
   * @defaultValue `"Math input menu"`
   */
  label?: string;
  /**
   * Chooses what's in the menu, each time it opens. It's given the default
   * groups for the input as it is now, and can add to them, filter them or
   * replace them. If it gives no items, the browser's own menu opens.
   *
   * The default groups are `"history"` (`"undo"` and `"redo"`),
   * `"clipboard"` (`"cut"`, `"copy"`, `"copy-as"`, `"paste"` and
   * `"select-all"`), `"editing-modes"` (an item for each mode, by its name)
   * and `"help"` (`"help"`). Each has only the items that work in the input.
   *
   * @example
   * ```ts
   * import { contextMenu } from "@bamboo-math/context-menu";
   *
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

/** The options `openContextMenu` takes. */
export interface OpenMenuOptions {
  /**
   * What to open the menu beside: an element, such as the button that opens it,
   * which also gets focus back if the menu closes with nothing chosen. Defaults
   * to the input's caret.
   */
  beside?: HTMLElement;
}
