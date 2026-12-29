import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { userEvent } from "vitest/browser";
import {
  defaults,
  defineKeyHandler,
  definePlugin,
  defineShorthand,
  memoryPreferenceStore,
  screenReader,
  type KeyHandler,
  type Verbosity,
} from "../index.js";
import { showHelpKeyHandler } from "../plugins/screen-reader/key-handlers.js";
import { replace } from "../compose.js";
import { createInput, helpScreen, helpSections, type Input } from "./index.js";
import type { CreateInputOptions } from "./create-input.js";
import { recordEvents } from "./events.test-helper.js";
import "./defaults.css";

// The help screen (ADR 0022): the help keys and `input.act` call the
// input's `showHelp`, by default a modal dialog inside the input listing
// its shortcuts, with controls for the user preferences.

/**
 * `defaults()`, with its `screenReader` plugin replaced by one with
 * `openHelp` in place of the built-in help key handler.
 */
const withHelpKeys = (...openHelp: KeyHandler[]) => {
  const reviewKeys = screenReader().keyHandlers ?? [];
  const reader = definePlugin("screenReader", () => ({
    keyHandlers: [
      ...openHelp,
      ...reviewKeys.filter((h) => h !== showHelpKeyHandler),
    ],
  }));
  return [defaults(), replace(reader())];
};

const cleanups: (() => void)[] = [];
beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  localStorage.clear();
});

function mount(
  options: Partial<CreateInputOptions> = {},
  parent: HTMLElement = document.body,
) {
  const element = document.createElement("span");
  parent.append(element);
  const input = createInput(element, {
    plugins: [defaults()],
    platform: "mac",
    ...options,
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  const textarea = element.querySelector("textarea")!;
  return { element, input, textarea };
}

/** Option+Shift+H on a Mac, which types "Ó" on a US keyboard. */
const optionShiftH = {
  key: "Ó",
  code: "KeyH",
  altKey: true,
  shiftKey: true,
};
const altShiftH = { key: "H", code: "KeyH", altKey: true, shiftKey: true };
const ctrlSlash = { key: "/", code: "Slash", ctrlKey: true };

/** Presses keys on `target`, returning whether the press was taken. */
function press(target: Element, init: KeyboardEventInit): boolean {
  const event = new KeyboardEvent("keydown", {
    ...init,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

function dialogOf(element: HTMLElement) {
  return element.querySelector("dialog");
}

/** The dialog's preference controls, by label. */
function selects(dialog: HTMLDialogElement) {
  return Object.fromEntries(
    [...dialog.querySelectorAll("select")].map((select) => [
      select.labels[0]!.textContent,
      select,
    ]),
  );
}

describe("opening and closing the default help screen", () => {
  test("Option+Shift+H opens a modal dialog in the input, Close focused", () => {
    const { element, input, textarea } = mount();
    input.focus();
    expect(press(textarea, optionShiftH)).toBe(true);
    const dialog = dialogOf(element)!;
    expect(dialog.open).toBe(true);
    expect(dialog.matches(":modal")).toBe(true);
    expect(document.activeElement?.textContent).toBe("Close");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  test("Close removes the dialog and puts focus back on the input", async () => {
    const { element, input, textarea } = mount();
    input.focus();
    press(textarea, optionShiftH);
    await userEvent.click(document.activeElement!);
    expect(dialogOf(element)).toBeNull();
    expect(document.activeElement).toBe(textarea);
  });

  test("Ctrl+/ opens it, and Escape closes it", async () => {
    const { element, input, textarea } = mount({ platform: "other" });
    input.focus();
    expect(press(textarea, ctrlSlash)).toBe(true);
    expect(dialogOf(element)?.open).toBe(true);
    await userEvent.keyboard("{Escape}");
    expect(dialogOf(element)).toBeNull();
    expect(document.activeElement).toBe(textarea);
  });

  test("the help key closes it too", () => {
    const { element, input, textarea } = mount({ platform: "other" });
    input.focus();
    press(textarea, altShiftH);
    expect(press(document.activeElement!, altShiftH)).toBe(true);
    expect(dialogOf(element)).toBeNull();
    expect(document.activeElement).toBe(textarea);
    press(textarea, ctrlSlash);
    expect(press(document.activeElement!, ctrlSlash)).toBe(true);
    expect(dialogOf(element)).toBeNull();
  });

  test("input.act opens it from a button, and opening it again keeps one", () => {
    const { element, input } = mount();
    input.act((tx) => tx.showHelp());
    input.act((tx) => tx.showHelp());
    expect(element.querySelectorAll("dialog")).toHaveLength(1);
    expect(dialogOf(element)?.open).toBe(true);
  });

  test("opening help announces nothing and changes nothing", async () => {
    const announce = vi.fn();
    const { input, textarea } = mount({ announce });
    const events = recordEvents(input);
    input.focus();
    await new Promise((resolve) => setTimeout(resolve, 20));
    announce.mockClear();
    const before = input.state.root;
    press(textarea, optionShiftH);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(announce).not.toHaveBeenCalled();
    expect(events).not.toHaveBeenCalled();
    expect(input.state.root).toBe(before);
  });

  test("works in an input inside another modal dialog", async () => {
    const outer = document.createElement("dialog");
    document.body.append(outer);
    cleanups.push(() => outer.remove());
    outer.showModal();
    const { element, input, textarea } = mount({}, outer);
    input.focus();
    press(textarea, optionShiftH);
    const dialog = dialogOf(element)!;
    expect(dialog.matches(":modal")).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard("{Escape}");
    expect(dialogOf(element)).toBeNull();
    expect(outer.open).toBe(true);
    expect(document.activeElement).toBe(textarea);
  });

  test("clicking a control in the dialog focuses it", async () => {
    const { element, input } = mount();
    input.act((tx) => tx.showHelp());
    const select = dialogOf(element)!.querySelector("select")!;
    await userEvent.click(select);
    expect(document.activeElement).toBe(select);
    await userEvent.keyboard("{Escape}");
  });

  test("destroying the input removes an open dialog", () => {
    const { element, input } = mount();
    input.act((tx) => tx.showHelp());
    input.destroy();
    expect(dialogOf(element)).toBeNull();
    cleanups.pop();
    element.remove();
  });
});

describe("what the default help screen lists", () => {
  test("the shortcuts and shorthands, with keys for a Mac", () => {
    const { element, input } = mount({ platform: "mac" });
    input.act((tx) => tx.showHelp());
    const dialog = dialogOf(element)!;
    const headings = [...dialog.querySelectorAll("h3")].map(
      (h) => h.textContent,
    );
    expect(headings).toEqual([
      "Preferences",
      "Moving",
      "Editing",
      "Review",
      "Structures",
      "Greek letters",
      "Symbols",
    ]);
    const text = dialog.textContent!;
    expect(text).toContain("Read all");
    expect(text).toContain("⌥⇧R");
    expect(text).toContain("Option Shift R");
    expect(text).toContain("Square root");
    expect(text).toContain("sqrt");
    expect(text).not.toContain("Alt+Shift+R");
  });

  test("keys for another platform", () => {
    const { element, input } = mount({ platform: "windows" });
    input.act((tx) => tx.showHelp());
    const text = dialogOf(element)!.textContent!;
    expect(text).toContain("Alt+Shift+R");
    expect(text).toContain("Ctrl+←");
    expect(text).not.toContain("⌥");
  });

  test("the dialog is named by its title", () => {
    const { element, input } = mount();
    input.act((tx) => tx.showHelp());
    const dialog = dialogOf(element)!;
    const title = document.getElementById(
      dialog.getAttribute("aria-labelledby")!,
    );
    expect(title?.textContent).toBe("Math input help");
  });

  test("shortcuts and shorthands in plugin order, though later plugins win", () => {
    const pluginOf = (name: string, key: string) =>
      definePlugin(name, () => ({
        keyHandlers: [
          defineKeyHandler({
            keys: key,
            handle: () => {},
            help: { name: `${name} key`, section: "Test" },
          }),
        ],
        shorthands: [
          defineShorthand({
            match: name,
            replace: [],
            help: { name: `${name} shorthand`, section: "Test" },
          }),
        ],
      }))();
    const { input } = mount({
      plugins: [pluginOf("first", "Alt+1"), pluginOf("second", "Alt+2")],
    });
    expect(
      helpSections(input).map(({ heading, items }) => [
        heading,
        items.map(({ name }) => name),
      ]),
    ).toEqual([
      [
        "Test",
        ["first key", "second key", "first shorthand", "second shorthand"],
      ],
    ]);
  });
});

describe("on a read-only input (#248)", () => {
  const headings = (input: Input) =>
    helpSections(input).map(({ heading }) => heading);

  test("lists only what works there: no shorthands, editing or structures", () => {
    const { input } = mount({ readOnly: true });
    expect(headings(input)).toEqual(["Moving", "Preferences", "Review"]);
  });

  test("lists everything again once editable", () => {
    const { input } = mount({ readOnly: true });
    input.readOnly = false;
    expect(headings(input)).toEqual(
      expect.arrayContaining(["Moving", "Editing", "Structures", "Review"]),
    );
  });

  test("the dialog leaves out the editing commands", () => {
    const { element, input } = mount({ readOnly: true });
    input.act((tx) => tx.showHelp());
    const text = dialogOf(element)!.textContent!;
    expect(text).toContain("Read all");
    expect(text).not.toContain("Delete chunk");
    expect(text).not.toContain("Square root");
  });
});

describe("preference controls", () => {
  test("show the value in use, and a change goes to the store at once", async () => {
    const verbosity = memoryPreferenceStore<Verbosity>("brief");
    const { element, input } = mount({
      preferenceOptions: { verbosity: { store: verbosity } },
    });
    input.act((tx) => tx.showHelp());
    const select = selects(dialogOf(element)!)["Verbosity"]!;
    expect(select.value).toBe("brief");
    await userEvent.selectOptions(select, "superbrief");
    expect(verbosity.get()).toBe("superbrief");
  });

  test("offer only the allowed values, and hide one with a single value", () => {
    const { element, input } = mount({
      preferenceOptions: {
        verbosity: { allowed: ["verbose", "superbrief"] },
        upDownToEdges: { allowed: [true] },
      },
    });
    input.act((tx) => tx.showHelp());
    const controls = selects(dialogOf(element)!);
    expect(Object.keys(controls)).toEqual([
      "Verbosity",
      "Left and Right",
      "Backspace and Delete",
      "Editing mode",
    ]);
    expect(
      [...controls["Verbosity"]!.options].map((option) => option.value),
    ).toEqual(["verbose", "superbrief"]);
  });

  test("a stored value the input doesn't allow shows the value in use", () => {
    const verbosity = memoryPreferenceStore<Verbosity>("brief");
    const { element, input } = mount({
      preferenceOptions: {
        verbosity: { store: verbosity, allowed: ["verbose", "superbrief"] },
      },
    });
    input.act((tx) => tx.showHelp());
    expect(selects(dialogOf(element)!)["Verbosity"]!.value).toBe("verbose");
  });

  test("a boolean preference is written as a boolean", async () => {
    const upDownToEdges = memoryPreferenceStore<boolean>();
    const { element, input } = mount({
      preferenceOptions: { upDownToEdges: { store: upDownToEdges } },
    });
    input.act((tx) => tx.showHelp());
    const select = selects(dialogOf(element)!)["Up and Down"]!;
    await userEvent.selectOptions(select, "true");
    expect(upDownToEdges.get()).toBe(true);
  });
});

describe("replacing the help screen", () => {
  test("a custom showHelp is called with the input, in place of the dialog", () => {
    const showHelp = vi.fn();
    const { element, input, textarea } = mount({ showHelp });
    input.focus();
    press(textarea, optionShiftH);
    expect(showHelp).toHaveBeenCalledWith(input);
    expect(dialogOf(element)).toBeNull();
  });

  test("showHelp can be set on the input", () => {
    const showHelp = vi.fn();
    const { input } = mount();
    input.showHelp = showHelp;
    input.act((tx) => tx.showHelp());
    expect(showHelp).toHaveBeenCalledWith(input);
    expect(input.showHelp).toBe(showHelp);
  });

  test("helpScreen changes the title and intro, and leaves out preferences", () => {
    const { element, input } = mount({
      showHelp: helpScreen({
        title: "Keys",
        intro: "What the keys do.",
        preferences: false,
      }),
    });
    input.act((tx) => tx.showHelp());
    const dialog = dialogOf(element)!;
    expect(dialog.querySelector("h2")?.textContent).toBe("Keys");
    expect(dialog.textContent).toContain("What the keys do.");
    expect(dialog.querySelector("select")).toBeNull();
  });

  test("helpScreen sections add to or replace the default sections", () => {
    const { element, input } = mount({
      showHelp: helpScreen({
        sections: (sections, shown: Input) => [
          ...sections.filter((section) => section.heading === "Review"),
          {
            heading: "Units",
            items: [
              {
                name: `Degrees on ${shown.platform}`,
                keys: [{ label: "deg", spoken: "D E G" }],
              },
            ],
          },
        ],
      }),
    });
    input.act((tx) => tx.showHelp());
    const dialog = dialogOf(element)!;
    const headings = [...dialog.querySelectorAll("h3")].map(
      (h) => h.textContent,
    );
    expect(headings).toEqual(["Preferences", "Review", "Units"]);
    expect(dialog.textContent).toContain("Degrees on mac");
  });

  test("helpScreen() is the default", () => {
    const { element, input } = mount();
    input.act((tx) => tx.showHelp());
    const dialog = dialogOf(element)!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector("h2")?.textContent).toBe("Math input help");
    expect(dialog.querySelector("select")).not.toBeNull();
  });

  test("helpScreen() with no options shows the default screen", () => {
    const { element, input } = mount({ showHelp: helpScreen() });
    input.act((tx) => tx.showHelp());
    const dialog = dialogOf(element)!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector("h2")?.textContent).toBe("Math input help");
    expect(dialog.querySelector("select")).not.toBeNull();
  });
});

describe("the help hint", () => {
  test("names the help key for the platform in aria-description", () => {
    const { textarea, input } = mount({ platform: "mac" });
    expect(textarea.getAttribute("aria-description")).toBe(
      "Option Shift H for math commands",
    );
    input.platform = "windows";
    expect(textarea.getAttribute("aria-description")).toBe(
      "Alt Shift H for math commands",
    );
  });

  test("removing the help key handler removes the hint and frees the keys", () => {
    const showHelp = vi.fn();
    const { textarea, input } = mount({ showHelp });
    input.plugins = withHelpKeys();
    expect(textarea.hasAttribute("aria-description")).toBe(false);
    input.focus();
    // Option+Shift+H now types its character, as on any text field.
    press(textarea, optionShiftH);
    expect(input.value.map((bead) => bead.properties.value)).toEqual(["Ó"]);
    expect(press(textarea, ctrlSlash)).toBe(false);
    expect(showHelp).not.toHaveBeenCalled();
  });

  test("names the keys of a help key handler that has no help of its own", () => {
    const { textarea, input } = mount({ platform: "mac" });
    const openHelp = defineKeyHandler({
      keys: "Alt+Shift+KeyQ",
      handle: (_press, tx) => tx.showHelp(),
    });
    input.plugins = withHelpKeys(openHelp);
    expect(textarea.getAttribute("aria-description")).toBe(
      "Option Shift Q for math commands",
    );
  });

  test("its wording can be replaced", () => {
    const { textarea, input } = mount({
      helpHint: (keys) => `Press ${keys} for help`,
    });
    expect(textarea.getAttribute("aria-description")).toBe(
      "Press Option Shift H for help",
    );
    input.helpHint = () => undefined;
    expect(textarea.hasAttribute("aria-description")).toBe(false);
  });
});
