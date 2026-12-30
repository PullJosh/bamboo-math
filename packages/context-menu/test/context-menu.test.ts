import { describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { defaults, defineKeyHandler, definePlugin } from "@bamboo-math/input";
import { helpSections } from "@bamboo-math/input/dom";
import { bead, char } from "@bamboo-math/strands";
import { contextMenu, openContextMenu } from "../src/index.js";
import {
  addButton,
  itemNamed,
  itemNames,
  menuIn,
  setUp,
  settled,
} from "./helpers.js";

const focusedItem = () => document.activeElement?.getAttribute("data-item");
const press = (keys: string) => userEvent.keyboard(keys);
const math = (element: HTMLElement) =>
  element.querySelector<HTMLElement>("[data-root]")!;

describe("opening", () => {
  test("a right-click opens it at the pointer, in place of the browser's", async () => {
    const { element } = setUp();
    const events: MouseEvent[] = [];
    window.addEventListener("contextmenu", (e) => events.push(e), {
      once: true,
    });
    await userEvent.click(math(element), { button: "right" });
    const menu = menuIn(element)!;
    expect(menu.matches(":popover-open")).toBe(true);
    expect(events[0]!.defaultPrevented).toBe(true);
    const box = menu.getBoundingClientRect();
    expect(box.left).toBeCloseTo(events[0]!.clientX, 0);
    expect(box.top).toBeCloseTo(events[0]!.clientY, 0);
    // As in a native menu, nothing is highlighted until the pointer moves.
    expect(document.activeElement).toBe(menu);
  });

  test("Shift+right-click leaves the browser's own menu", async () => {
    const { element } = setUp();
    let prevented: boolean | undefined;
    const record = (event: Event) => (prevented = event.defaultPrevented);
    window.addEventListener("contextmenu", record, { once: true });
    await userEvent.click(math(element), {
      button: "right",
      modifiers: ["Shift"],
    });
    window.removeEventListener("contextmenu", record);
    expect(menuIn()).toBe(null);
    expect(prevented).not.toBe(true);
  });

  test("the keyboard's menu key opens it at the caret, on the first item", async () => {
    const { element, input } = setUp({ text: "1234567" });
    await press("{Home}{ArrowRight}");
    const caret = input.caretBox!;
    // Playwright's browsers don't make the event for the key.
    element
      .querySelector("textarea")!
      .dispatchEvent(
        new MouseEvent("contextmenu", { bubbles: true, cancelable: true }),
      );
    const box = menuIn()!.getBoundingClientRect();
    expect(box.left).toBeCloseTo(caret.left, 0);
    expect(box.top).toBeCloseTo(caret.bottom, 0);
    expect(focusedItem()).toBe("undo");
  });

  test.each(["math", "latex"])(
    "Shift+F10 opens it on a Mac, whose browsers don't, in the mode %s",
    async (mode) => {
      setUp({ mode, options: { platform: "mac" } });
      await press("{Shift>}{F10}{/Shift}");
      expect(menuIn()).not.toBe(null);
      expect(focusedItem()).toBe("undo");
    },
  );

  test("the help screen lists its key", () => {
    const { input } = setUp();
    const items = helpSections(input).flatMap((section) => section.items);
    expect(items.find(({ name }) => name === "Open the menu")?.keys).toEqual([
      { label: "Shift+F10", spoken: "Shift F10" },
    ]);
  });

  test("a disabled input, or one without the plugin, has none", () => {
    const disabled = setUp({ options: { disabled: true } });
    expect(openContextMenu(disabled.input)).toBe(false);
    const without = setUp({ options: { plugins: [defaults()] } });
    expect(openContextMenu(without.input)).toBe(false);
    expect(menuIn()).toBe(null);
  });

  test("stays on the screen in its far corner", () => {
    const { element, input } = setUp();
    Object.assign(element.style, {
      position: "fixed",
      right: "0",
      bottom: "0",
    });
    openContextMenu(input);
    const box = menuIn()!.getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.top).toBeGreaterThanOrEqual(0);
    // Firefox rounds its sizes, so an edge can be a hair past the screen's.
    const hair = 0.01;
    expect(box.right).toBeLessThanOrEqual(innerWidth + hair);
    expect(box.bottom).toBeLessThanOrEqual(innerHeight + hair);
  });
});

describe("to a screen reader", () => {
  test("it's a named menu of items, choices, groups and shortcuts", () => {
    const { input } = setUp();
    openContextMenu(input);
    const menu = menuIn()!;
    expect(menu.ariaLabel).toBe("Math input menu");
    const undo = itemNamed("undo");
    expect(undo.role).toBe("menuitem");
    expect(undo.getAttribute("aria-keyshortcuts")).toBe("Control+Z");
    expect(undo.querySelector("kbd")!.ariaHidden).toBe("true");
    expect(itemNamed("help").getAttribute("aria-keyshortcuts")).toBe(
      "Alt+Shift+H",
    );
    expect(itemNamed("math").role).toBe("menuitemradio");
    expect(itemNamed("math").ariaChecked).toBe("true");
    expect(itemNamed("latex").ariaChecked).toBe("false");
    const group = menu.querySelector("[data-group=editing-modes]")!;
    const heading = document.getElementById(
      group.getAttribute("aria-labelledby")!,
    );
    expect(group.role).toBe("group");
    expect(heading?.textContent).toBe("Edit as");
    // The keys that go from one mode to the next are the group's.
    expect(group.getAttribute("aria-keyshortcuts")).toBe("Alt+Shift+F");
    const keys = group.querySelector(".bamboo-menu-heading kbd")!;
    expect(keys.textContent).toBe("Alt+Shift+F");
    expect(keys.ariaHidden).toBe("true");
  });

  test("closing it reads nothing again", async () => {
    const { input, said } = setUp();
    openContextMenu(input);
    await press("{Escape}");
    await settled();
    expect(said).toEqual([]);
  });
});

describe("the keyboard in the menu", () => {
  test("arrows, Home and End move and wrap, over disabled items too", async () => {
    const { input } = setUp();
    openContextMenu(input);
    const names = itemNames();
    await press("{ArrowDown}");
    expect(focusedItem()).toBe(names[1]);
    await press("{ArrowUp}{ArrowUp}");
    expect(focusedItem()).toBe(names.at(-1));
    await press("{ArrowDown}");
    expect(focusedItem()).toBe(names[0]);
    await press("{End}");
    expect(focusedItem()).toBe(names.at(-1));
    await press("{Home}");
    expect(focusedItem()).toBe(names[0]);
  });

  test("typing goes to the item that starts with it", async () => {
    const { input } = setUp();
    openContextMenu(input);
    await press("la");
    expect(focusedItem()).toBe("latex");
  });

  test("the same letter again goes on to the next item", async () => {
    const { input } = setUp();
    openContextMenu(input);
    await press("p");
    expect(focusedItem()).toBe("paste");
    await press("p");
    expect(focusedItem()).toBe("plain-text");
    await press("p");
    expect(focusedItem()).toBe("paste");
  });

  test.each(["{Enter}", " "])("%j chooses", async (key) => {
    const { input } = setUp();
    openContextMenu(input);
    itemNamed("select-all").focus();
    await press(key);
    expect(menuIn()).toBe(null);
    expect(input.value).toHaveLength(2);
    expect(input.state.selection.anchor.gap).toBe(0);
  });

  test("a disabled item isn't chosen and doesn't close the menu", async () => {
    const { input } = setUp();
    openContextMenu(input);
    await press("{Enter}");
    expect(focusedItem()).toBe("undo");
  });

  test("Escape closes only the menu, with focus and selection as they were", async () => {
    const { element, input } = setUp({ selected: [0, 1] });
    const heard = vi.fn();
    document.addEventListener("keydown", heard);
    const before = input.state.selection;
    openContextMenu(input);
    await press("{Escape}");
    document.removeEventListener("keydown", heard);
    expect(menuIn()).toBe(null);
    expect(element.contains(document.activeElement)).toBe(true);
    expect(input.state.selection).toEqual(before);
    expect(heard).not.toHaveBeenCalled();
  });

  test("Tab closes it and moves on from the input", async () => {
    const { input } = setUp();
    const after = document.createElement("input");
    input.element.after(after);
    openContextMenu(input);
    await press("{Tab}");
    expect(menuIn()).toBe(null);
    expect(document.activeElement).toBe(after);
    after.remove();
  });
});

describe("the pointer in the menu", () => {
  test("highlights the item it's on, by focus", async () => {
    const { input } = setUp();
    openContextMenu(input);
    await userEvent.hover(itemNamed("latex"));
    expect(focusedItem()).toBe("latex");
  });

  test("a press elsewhere closes it and does what it would have", async () => {
    const { input } = setUp();
    const clicked = vi.fn();
    const button = addButton("elsewhere", clicked);
    button.style.cssText = "position: fixed; right: 0; bottom: 0";
    openContextMenu(input);
    await userEvent.click(button);
    expect(menuIn()).toBe(null);
    expect(clicked).toHaveBeenCalledOnce();
  });
});

describe("openContextMenu beside a button", () => {
  test("gives focus back to the button, or to the input once an item is chosen", async () => {
    const { element, input } = setUp();
    const button = addButton("Menu", () =>
      openContextMenu(input, { beside: button }),
    );
    await userEvent.click(button);
    const box = menuIn()!.getBoundingClientRect();
    expect(box.top).toBeCloseTo(button.getBoundingClientRect().bottom, 0);
    await press("{Escape}");
    expect(document.activeElement).toBe(button);
    await userEvent.click(button);
    await userEvent.click(itemNamed("select-all"));
    expect(element.contains(document.activeElement)).toBe(true);
  });
});

describe("what the menu acts on stays in sight", () => {
  const style = (element: HTMLElement, selector: string) =>
    getComputedStyle(element.querySelector(selector)!);

  test("the caret and the focus ring", async () => {
    const { element, input } = setUp();
    const ring = getComputedStyle(element).outlineStyle;
    expect(ring).not.toBe("none");
    openContextMenu(input);
    expect(style(element, "[data-caret]").animationName).toBe("bamboo-blink");
    expect(getComputedStyle(element).outlineStyle).toBe(ring);
    await press("{ArrowDown}");
    expect(getComputedStyle(element).outlineStyle).toBe(ring);
  });

  test("the selection, also from a button outside the input", async () => {
    const { element, input } = setUp({ selected: [0, 1] });
    const color = style(element, "[data-highlight]").backgroundColor;
    const button = addButton("Menu", () =>
      openContextMenu(input, { beside: button }),
    );
    await userEvent.click(button);
    expect(style(element, "[data-highlight]").backgroundColor).toBe(color);
    await press("{Escape}");
    expect(style(element, "[data-highlight]").backgroundColor).not.toBe(color);
  });

  test("a text mode's preview, unless the user sent it away", async () => {
    const { element, input } = setUp({ mode: "latex" });
    const preview = element.querySelector("[data-bamboo-preview]")!;
    openContextMenu(input);
    expect(preview.matches(":popover-open")).toBe(true);
    await press("{Escape}");
    expect(preview.matches(":popover-open")).toBe(true);
    await press("{Escape}");
    expect(preview.matches(":popover-open")).toBe(false);
    openContextMenu(input);
    expect(preview.matches(":popover-open")).toBe(false);
  });
});

describe("the groups option", () => {
  const star = definePlugin("star", () => ({
    keyHandlers: [
      defineKeyHandler({
        keys: "Alt+8",
        handle: (_, tx) => tx.insert([bead(char, { value: "⋆" })]),
      }),
    ],
  }));

  test("adds items, which press their keys unless they say what to do", async () => {
    const run = vi.fn();
    const { input } = setUp({
      options: {
        plugins: [
          defaults(),
          star(),
          contextMenu({
            groups: (groups) => [
              {
                name: "insert",
                items: [
                  { name: "star", label: "Star", keys: "Alt+8" },
                  { name: "own", label: "Own", run },
                  { name: "unknown", label: "Unknown", keys: "F7" },
                ],
              },
              ...groups.filter(({ name }) => name === "help"),
            ],
          }),
        ],
      },
    });
    openContextMenu(input);
    expect(itemNames()).toEqual(["star", "own", "unknown", "help"]);
    expect(itemNamed("unknown").ariaDisabled).toBe("true");
    await userEvent.click(itemNamed("star"));
    expect(input.value.at(-1)).toEqual(bead(char, { value: "⋆" }));
    openContextMenu(input);
    await userEvent.click(itemNamed("own"));
    expect(run).toHaveBeenCalledExactlyOnceWith(input);
  });

  test("pressed keys are disabled where they'd edit a read-only input", () => {
    const { input } = setUp({
      options: { readOnly: true },
      menu: {
        groups: () => [
          { name: "all", items: [{ name: "slash", label: "/", keys: "/" }] },
        ],
      },
    });
    openContextMenu(input);
    expect(itemNamed("slash").ariaDisabled).toBe("true");
  });

  test("with no items, the browser's own menu opens", async () => {
    const { element } = setUp({ menu: { groups: () => [] } });
    let prevented: boolean | undefined;
    window.addEventListener(
      "contextmenu",
      (event) => (prevented = event.defaultPrevented),
      { once: true },
    );
    await userEvent.click(math(element), { button: "right" });
    expect(menuIn()).toBe(null);
    expect(prevented).toBe(false);
  });
});

describe("cleaning up", () => {
  test("leaving the plugin out, or destroying the input, closes the menu", () => {
    const { input } = setUp();
    openContextMenu(input);
    input.plugins = [defaults()];
    expect(menuIn()).toBe(null);
    expect(openContextMenu(input)).toBe(false);
    input.plugins = [defaults(), contextMenu()];
    openContextMenu(input);
    input.destroy();
    expect(menuIn()).toBe(null);
  });
});

test("one class is enough to restyle it, wherever the page's stylesheet is", () => {
  const style = document.createElement("style");
  style.textContent = `.bamboo-menu-item { padding: 11px } .bamboo-menu { --bamboo-menu-background: rgb(1, 2, 3) }`;
  document.head.prepend(style);
  const { input } = setUp();
  openContextMenu(input);
  expect(getComputedStyle(itemNamed("undo")).paddingTop).toBe("11px");
  expect(getComputedStyle(menuIn()!).backgroundColor).toBe("rgb(1, 2, 3)");
  style.remove();
});
