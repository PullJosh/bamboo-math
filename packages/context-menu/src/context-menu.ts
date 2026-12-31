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
 * Adds a right-click menu to a math input, with undo and redo, cut, copy and
 * paste, a choice of how to edit the math (such as LaTeX), and help. The
 * browser's own menu is of little use there, since it treats the math as
 * ordinary text on the page.
 *
 * It's a plugin, which is how features are added to an input. The default
 * plugins don't include it, so add it to the input's `plugins` next to
 * `defaults()`, and import its stylesheet,
 * `@bamboo-math/context-menu/context-menu.css`. To change what's in the menu,
 * use the `groups` option (see {@link ContextMenuOptions}).
 *
 * **Opening it.** Besides a right-click, the menu opens with the keyboard's
 * menu key, with Shift+F10 (on a Mac too), and with a long press in browsers
 * that support that. Some people can't do any of these, so you can also open it
 * from a button, with {@link openContextMenu}. Holding Shift while
 * right-clicking still opens the browser's own menu.
 *
 * **Using it.** Screen readers present it as a menu, and read out its items,
 * choices and shortcuts. The arrow keys, Home and End move through it, as does
 * typing the first letters of an item. Enter or Space chooses an item, and
 * Escape or Tab closes the menu. Focus then goes back to the input, with the
 * same math selected, or to the button that opened the menu if nothing was
 * chosen.
 *
 * **Styling it.** For different colors or corners, set the stylesheet's
 * `--bamboo-menu-*` custom properties, such as `--bamboo-menu-background`, on
 * `.bamboo-menu`. For more, write rules for the classes `bamboo-menu`,
 * `bamboo-menu-group`, `bamboo-menu-heading`, `bamboo-menu-item`,
 * `bamboo-menu-label` and `bamboo-menu-keys`. Yours always win, because the
 * stylesheet's own rules have no specificity.
 *
 * @example
 * ```ts
 * import { contextMenu } from "@bamboo-math/context-menu";
 * import "@bamboo-math/context-menu/context-menu.css";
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
 * Opens an input's right-click menu from your own code. Use it to put a menu
 * button beside the input, for people who can't right-click or don't know that
 * they can.
 *
 * The input needs the {@link contextMenu} plugin, which is what adds the menu.
 *
 * @param input - The input whose menu to open, as `createInput` returns it.
 * With the React and Svelte components, it's what `ref` or `bind:input` gives
 * you.
 * @param options - Where to open the menu. Without this, it opens at the
 * input's caret.
 * @returns Whether the menu opened. It doesn't if the input lacks the plugin or
 * is disabled, or if there are no items to show.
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
