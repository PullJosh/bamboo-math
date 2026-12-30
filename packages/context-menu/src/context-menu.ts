// The `contextMenu` plugin: when the menu opens and what's in it. `menu.ts`
// is the menu itself.

import {
  defineKeyHandler,
  definePlugin,
  handleKeyPress,
} from "@bamboo-math/input";
import type { Input } from "@bamboo-math/input/dom";
import { defaultGroups, watchPasting } from "./default-groups.js";
import { pressOf } from "./keys.js";
import { showMenu, type OpenMenu, type Place } from "./menu.js";
import type {
  ContextMenuOptions,
  MenuGroup,
  MenuItem,
  OpenMenuOptions,
} from "./types.js";

/** Each input's way to open its menu, while it has the plugin. */
const openers = new WeakMap<
  Input,
  (place: Place, focusFirst: boolean, back?: HTMLElement) => boolean
>();

/**
 * The plugin that gives an input a menu of its own on right-click: undo and
 * redo, the clipboard, the editing modes and help, or what the `groups` option
 * chooses. It isn't in `defaults()`. Import its stylesheet beside it,
 * `@bamboo-math/context-menu/context-menu.css`.
 *
 * It also opens with the keyboard's menu key, Shift+F10 (on a Mac too), a long
 * press where the browser has one, and {@link openContextMenu}. Shift with a
 * right-click still opens the browser's own menu.
 *
 * It's a menu to screen readers, with its items, choices and shortcuts. The
 * arrow keys, Home, End and typing an item's first letters move through it,
 * Enter and Space choose, and Escape and Tab close it. Focus then goes back to
 * the input with the selection as it was.
 *
 * Style it with the classes `bamboo-menu`, `bamboo-menu-group`,
 * `bamboo-menu-heading`, `bamboo-menu-item`, `bamboo-menu-label` and
 * `bamboo-menu-keys`. The stylesheet's rules have no specificity, so any rule
 * of yours overrides them, and its colors and sizes are `--bamboo-menu-*`
 * custom properties.
 *
 * @example
 * ```ts
 * import { contextMenu } from "@bamboo-math/context-menu";
 * import { defaults } from "@bamboo-math/input";
 * import { createInput } from "@bamboo-math/input/dom";
 *
 * createInput("#answer", { plugins: [defaults(), contextMenu()] });
 * ```
 */
export const contextMenu = definePlugin(
  "contextMenu",
  (options: ContextMenuOptions = {}) => ({
    keyHandlers: [
      defineKeyHandler({
        keys: "Shift+F10",
        help: { name: "Open the menu", section: "Review" },
        inTextModes: true,
        // Only for the help screen. Taking no action leaves the key to the
        // browser, which opens the menu with it, or to `onKeyDown` below.
        handle: () => {},
      }),
    ],
    mount: (input: Input) => mount(input, options),
  }),
);

/**
 * Opens the menu of an input that has the {@link contextMenu} plugin, as a
 * button beside the input does, for those who can't right-click or don't know
 * to. Returns whether it opened: it doesn't without the plugin, with no items
 * to show, or while the input is disabled.
 *
 * @example
 * ```ts
 * import { contextMenu, openContextMenu } from "@bamboo-math/context-menu";
 * import { defaults } from "@bamboo-math/input";
 * import { createInput } from "@bamboo-math/input/dom";
 *
 * const input = createInput("#answer", { plugins: [defaults(), contextMenu()] });
 * const button = document.querySelector<HTMLButtonElement>("#answer-menu")!;
 * button.addEventListener("click", () => {
 *   openContextMenu(input, { beside: button });
 * });
 * ```
 */
export function openContextMenu(
  input: Input,
  { beside }: OpenMenuOptions = {},
): boolean {
  const place = beside?.getBoundingClientRect() ?? caretPlace(input);
  return openers.get(input)?.(place, true, beside) ?? false;
}

/** Beside the caret, or under the input where the caret can't be found. */
const caretPlace = (input: Input): Place =>
  input.caretBox ?? input.element.getBoundingClientRect();

function mount(input: Input, options: ContextMenuOptions): () => void {
  const { element } = input;
  const { label = "Math input menu", groups = (defaults) => defaults } =
    options;
  let menu: OpenMenu | undefined;
  /** Whether the pointer was the last thing the user used on the input. */
  let pointed = false;
  void watchPasting();

  const open = (place: Place, focusFirst: boolean, back?: HTMLElement) => {
    if (input.disabled) return false;
    menu?.close();
    const shown = groups(defaultGroups(input), input)
      .filter(({ items }) => items.length > 0)
      .map((group) => withDisabled(group, input));
    if (shown.length === 0) return false;
    menu = showMenu({
      parent: element,
      groups: shown,
      label,
      platform: input.platform,
      place,
      focusFirst,
      giveBack: () => (back ?? quietly(input)).focus(),
      choose(item) {
        // The announcement of what the item did is all there is to hear.
        input.focus({ quiet: true });
        if (item.run) item.run(input);
        else if (item.keys) input.press(pressOf(item.keys, input.platform));
      },
    });
    return true;
  };

  const onContextMenu = (event: MouseEvent) => {
    if (event.defaultPrevented) return;
    const target = event.target as Element;
    // The help screen's text, and the menu itself, are as any on the page.
    if (target.closest("dialog, [role=menu]")) return;
    if (pointed && event.shiftKey) return;
    const { clientX: x, clientY: y } = event;
    // Some browsers give no place, or a corner, when a key opens the menu.
    const at = { left: x, right: x, top: y, bottom: y };
    const place = pointed ? at : (input.caretBox ?? (x || y ? at : undefined));
    if (open(place ?? caretPlace(input), !pointed)) event.preventDefault();
  };
  const onPointerDown = () => (pointed = true);
  const onKeyDown = (event: KeyboardEvent) => {
    pointed = false;
    // A Mac's browsers have no key for the menu.
    if (input.platform !== "mac" || event.defaultPrevented) return;
    if (event.key !== "F10" || !event.shiftKey) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (open(caretPlace(input), true)) event.preventDefault();
  };
  element.addEventListener("contextmenu", onContextMenu);
  element.addEventListener("pointerdown", onPointerDown, true);
  element.addEventListener("keydown", onKeyDown);
  openers.set(input, open);
  return () => {
    menu?.close();
    openers.delete(input);
    element.removeEventListener("contextmenu", onContextMenu);
    element.removeEventListener("pointerdown", onPointerDown, true);
    element.removeEventListener("keydown", onKeyDown);
  };
}

const quietly = (input: Input) => ({
  focus: () => input.focus({ quiet: true }),
});

/** The group, with each item that doesn't say so disabled if it does nothing. */
function withDisabled(group: MenuGroup, input: Input): MenuGroup {
  const items = group.items.map((item) => ({
    ...item,
    disabled: item.disabled ?? !doesSomething(item, input),
  }));
  return { ...group, items };
}

/** Whether choosing an item does something, tried without applying it. */
function doesSomething({ run, keys }: MenuItem, input: Input): boolean {
  if (run) return true;
  if (!keys) return false;
  const { state, config, platform, readOnly, structsContext } = input;
  try {
    const result = handleKeyPress(state, pressOf(keys, platform), config, {
      platform,
      ...(structsContext && { structsContext }),
    });
    return !!result && (!readOnly || result.state.root === state.root);
  } catch {
    // What's wrong is reported when it's chosen.
    return true;
  }
}
