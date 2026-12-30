// The menu on the page, following the ARIA Authoring Practices' menu pattern:
// a popover, so nothing clips it, whose items take focus themselves. It knows
// nothing of math inputs.

import type { Input } from "@bamboo-math/input/dom";
import { ariaKeys, keysLabel, type Keys } from "./keys.js";
import type { MenuGroup, MenuItem } from "./types.js";

/** What the menu opens beside, in client coordinates. A point has no size. */
export type Place = Pick<DOMRect, "left" | "right" | "top" | "bottom">;

export interface MenuContents {
  /** The element the menu is put in. */
  parent: HTMLElement;
  groups: readonly MenuGroup[];
  label: string;
  platform: Input["platform"];
  place: Place;
  /**
   * Whether the first item takes focus, as when a key opened the menu. With
   * the pointer the menu itself does, and nothing is highlighted yet.
   */
  focusFirst: boolean;
  /** Gives focus back when the menu closes with nothing chosen. */
  giveBack: () => void;
  /** Called with the item chosen, once the menu has closed. */
  choose: (item: MenuItem) => void;
}

export interface OpenMenu {
  /** Closes the menu, giving focus back if it had it. */
  close(): void;
}

/** How long a pause starts a new search of the items' first letters. */
const searchPause = 500;

let ids = 0;

export function showMenu(contents: MenuContents): OpenMenu {
  const { parent, groups, label, platform, place } = contents;
  const items: { item: MenuItem; element: HTMLElement }[] = [];
  const menu = make("div", "bamboo-menu");
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", label);
  menu.setAttribute("popover", "manual");
  menu.tabIndex = -1;
  for (const group of groups) {
    const groupElement = make("div", "bamboo-menu-group");
    groupElement.setAttribute("role", "group");
    groupElement.setAttribute("data-group", group.name);
    if (group.label !== undefined) {
      const heading = make("div", "bamboo-menu-heading");
      heading.setAttribute("role", "presentation");
      const text = make("span", "bamboo-menu-label", group.label);
      text.id = `bamboo-menu-${++ids}`;
      groupElement.setAttribute("aria-labelledby", text.id);
      heading.append(text);
      if (group.keys) addKeys(groupElement, heading, group.keys, platform);
      groupElement.append(heading);
    }
    for (const item of group.items) {
      const element = itemElement(item, platform);
      items.push({ item, element });
      groupElement.append(element);
    }
    menu.append(groupElement);
  }

  const put = () => putBeside(menu, place);
  const isIn = (event: Event) => event.composedPath().includes(menu);
  let open = true;
  const close = (giveBack: boolean) => {
    if (!open) return;
    open = false;
    document.removeEventListener("pointerdown", onPressOutside, true);
    window.removeEventListener("resize", put);
    // First, so that the focus never falls to the page in between.
    if (giveBack) contents.giveBack();
    menu.remove();
  };
  const hasFocus = () =>
    menu.contains((menu.getRootNode() as Document | ShadowRoot).activeElement);

  /** The item that has focus, or -1. */
  const current = () =>
    items.findIndex(({ element }) => element.matches(":focus"));
  const focusItem = (index: number) => {
    items[(index + items.length) % items.length]!.element.focus();
  };
  const choose = (element: Element | null) => {
    const chosen = items.find((each) => each.element === element);
    if (!chosen || chosen.item.disabled) return;
    close(false);
    contents.choose(chosen.item);
  };

  let search = "";
  let searchedAt = -Infinity;
  /** Goes to the next item that starts with what's been typed. */
  const searchFor = (letter: string) => {
    const now = performance.now();
    if (now - searchedAt > searchPause) search = "";
    searchedAt = now;
    search += letter.toLowerCase();
    // The same letter again goes on to the next item with it.
    const repeated = [...search].every((each) => each === search[0]);
    const wanted = repeated ? search[0]! : search;
    const from = Math.max(current(), 0) + (repeated && current() >= 0 ? 1 : 0);
    for (let step = 0; step < items.length; step++) {
      const index = (from + step) % items.length;
      if (items[index]!.item.label.toLowerCase().startsWith(wanted)) {
        focusItem(index);
        return;
      }
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) return;
    if (event.key === "Tab") {
      // The browser then moves on from what the menu was opened from.
      close(true);
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const at = current();
    const keys: Record<string, () => void> = {
      ArrowDown: () => focusItem(at + 1),
      ArrowUp: () => focusItem(at < 0 ? -1 : at - 1),
      Home: () => focusItem(0),
      End: () => focusItem(-1),
      Escape: () => close(true),
      Enter: () => choose(items[at]?.element ?? null),
      " ": () => choose(items[at]?.element ?? null),
    };
    const does =
      keys[event.key] ??
      (event.key.length === 1 ? () => searchFor(event.key) : undefined);
    if (!does) return;
    event.preventDefault();
    // A dialog the input is in doesn't close with the menu.
    event.stopPropagation();
    does();
  };
  const itemOf = (event: Event) =>
    (event.target as Element).closest<HTMLElement>(".bamboo-menu-item");
  menu.addEventListener("keydown", onKeyDown);
  menu.addEventListener("click", (event) => choose(itemOf(event)));
  // One item is highlighted, whether the pointer or a key got there.
  menu.addEventListener("pointermove", (event) => {
    const element = itemOf(event);
    if (element?.matches(":focus")) return;
    (element ?? menu).focus({ preventScroll: true });
  });
  menu.addEventListener("pointerleave", () => {
    if (open) menu.focus({ preventScroll: true });
  });
  menu.addEventListener("focusout", (event) => {
    const to = event.relatedTarget as Node | null;
    // With nowhere to go, the window lost focus and will have it back.
    if (to && !menu.contains(to)) close(false);
  });
  /** A press outside closes the menu, then does what it would have. */
  const onPressOutside = (event: Event) => {
    if (!isIn(event)) close(true);
  };
  document.addEventListener("pointerdown", onPressOutside, true);
  window.addEventListener("resize", put);

  parent.append(menu);
  menu.showPopover();
  put();
  if (contents.focusFirst) focusItem(0);
  else menu.focus({ preventScroll: true });
  return { close: () => close(hasFocus()) };
}

function itemElement(item: MenuItem, platform: Input["platform"]): HTMLElement {
  const { name, label, keys, checked, radio, disabled } = item;
  const element = make("div", "bamboo-menu-item");
  const role =
    checked === undefined
      ? "menuitem"
      : radio
        ? "menuitemradio"
        : "menuitemcheckbox";
  element.setAttribute("role", role);
  element.setAttribute("data-item", name);
  element.tabIndex = -1;
  if (checked !== undefined) {
    element.setAttribute("aria-checked", String(checked));
  }
  // It still takes focus, so that a screen reader's user finds it.
  if (disabled) element.setAttribute("aria-disabled", "true");
  element.append(make("span", "bamboo-menu-label", label));
  if (keys) addKeys(element, element, keys, platform);
  return element;
}

/** Tells screen readers an element's keys, and shows them at the end of `row`. */
function addKeys(
  element: HTMLElement,
  row: HTMLElement,
  keys: Keys,
  platform: Input["platform"],
): void {
  element.setAttribute("aria-keyshortcuts", ariaKeys(keys, platform));
  const shown = make("kbd", "bamboo-menu-keys", keysLabel(keys, platform));
  shown.setAttribute("aria-hidden", "true");
  row.append(shown);
}

/**
 * Works out where the menu goes and gives it to the stylesheet, as
 * `--bamboo-menu-left` and `--bamboo-menu-top`: below the place and to its
 * right (its left where text runs leftward), or on the other side where that
 * doesn't fit, and always on the screen.
 */
function putBeside(menu: HTMLElement, place: Place): void {
  const { width, height } = menu.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  const rightward = place.left + width <= clientWidth;
  const leftward = place.right - width >= 0;
  const rtl = getComputedStyle(menu).direction === "rtl";
  const left = (rtl ? !leftward : rightward || !leftward)
    ? place.left
    : place.right - width;
  // With room on neither side, it stays as near as it can to below.
  const below = place.bottom + height <= clientHeight || place.top < height;
  const top = below ? place.bottom : place.top - height;
  const within = (value: number, room: number) =>
    `${Math.max(0, Math.min(value, room))}px`;
  menu.style.setProperty(
    "--bamboo-menu-left",
    within(left, clientWidth - width),
  );
  menu.style.setProperty(
    "--bamboo-menu-top",
    within(top, clientHeight - height),
  );
}

function make(tag: string, className: string, text?: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
