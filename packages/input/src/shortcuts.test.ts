import { describe, expect, expectTypeOf, test } from "vitest";
import {
  defaults,
  resolvePlugins,
  defineKeyHandler,
  defineShorthand,
  type KeyHandler,
  type Platform,
  type Shorthand,
} from "./index.js";
import {
  keysLabel,
  keysSpoken,
  listShortcuts,
  listShorthands,
  type Shortcut,
} from "./shortcuts.js";
import { moveByChunk } from "./plugins/editing/chunk.js";
import {
  readAllCommand,
  showHelpKeyHandler,
} from "./plugins/screen-reader/key-handlers.js";

const handle = () => {};

// The built-ins, in the order the help screen lists them.
const { helpOrder } = resolvePlugins([defaults()]);

function shortcutOf(
  handler: Parameters<typeof listShortcuts>[0][number],
  platform: Platform,
): Shortcut {
  return listShortcuts([handler], platform)[0]!;
}

describe("listShortcuts", () => {
  test("lists key handlers that describe themselves, in config order", () => {
    const keyHandlers = [
      defineKeyHandler({ keys: "a", handle }),
      defineKeyHandler({ keys: "b", help: { name: "Bee" }, handle }),
      defineKeyHandler({
        keys: "c",
        help: { name: "Sea", section: "Water" },
        handle,
      }),
    ];
    expect(listShortcuts(keyHandlers, "other")).toEqual([
      { name: "Bee", keys: [{ key: "B", modifiers: [], platform: "other" }] },
      {
        name: "Sea",
        section: "Water",
        keys: [{ key: "C", modifiers: [], platform: "other" }],
      },
    ]);
  });

  test("a help section is a built-in section's name or any string of your own", () => {
    type BuiltInSection =
      "Editing" | "Moving" | "Structures" | "Preferences" | "Review";
    type Section = BuiltInSection | (string & {});
    expectTypeOf<
      Exclude<NonNullable<KeyHandler["help"]>["section"], undefined>
    >().toEqualTypeOf<Section>();
    expectTypeOf<
      Exclude<NonNullable<Shorthand["help"]>["section"], undefined>
    >().toEqualTypeOf<Section>();
    const mine = defineKeyHandler({
      keys: "u",
      help: { name: "Units", section: "My plugin" },
      handle,
    });
    expect(shortcutOf(mine, "other").section).toBe("My plugin");
  });

  test("resolves keys for the platform as structured data", () => {
    expect(shortcutOf(readAllCommand, "mac").keys).toEqual([
      { key: "R", modifiers: ["alt", "shift"], platform: "mac" },
    ]);
    expect(shortcutOf(moveByChunk, "mac").keys).toEqual([
      { key: "ArrowLeft", modifiers: ["alt"], platform: "mac" },
      { key: "ArrowRight", modifiers: ["alt"], platform: "mac" },
    ]);
    expect(shortcutOf(moveByChunk, "windows").keys).toEqual([
      { key: "ArrowLeft", modifiers: ["ctrl"], platform: "windows" },
      { key: "ArrowRight", modifiers: ["ctrl"], platform: "windows" },
    ]);
  });

  test("resolves Mod to Command on a Mac and Ctrl elsewhere", () => {
    const save = defineKeyHandler({
      keys: "Mod+Shift+k",
      help: { name: "Keep" },
      handle,
    });
    expect(shortcutOf(save, "mac").keys).toEqual([
      { key: "K", modifiers: ["shift", "meta"], platform: "mac" },
    ]);
    expect(shortcutOf(save, "other").keys).toEqual([
      { key: "K", modifiers: ["ctrl", "shift"], platform: "other" },
    ]);
  });

  test("the built-ins that describe themselves, in plugin order", () => {
    const names = listShortcuts(helpOrder.keyHandlers, "other").map(
      (shortcut) => shortcut.name,
    );
    expect(names).toEqual([
      "Move by chunk",
      "Select by chunk",
      "Delete chunk",
      "New row",
      "New column",
      "Next editing mode",
      "Read all",
      "Where am I",
      "Read slot",
      "Read selection",
      "Cycle verbosity",
      "Help",
      "Fraction",
      "Superscript",
      "Subscript",
    ]);
  });
});

describe("keysLabel and keysSpoken", () => {
  function formatted(
    handler: Parameters<typeof listShortcuts>[0][number],
    platform: Platform,
  ) {
    return shortcutOf(handler, platform).keys.map((keys) => [
      keysLabel(keys),
      keysSpoken(keys),
    ]);
  }

  test("on a Mac, with symbols and Option", () => {
    expect(formatted(readAllCommand, "mac")).toEqual([
      ["⌥⇧R", "Option Shift R"],
    ]);
    expect(formatted(showHelpKeyHandler, "mac")).toEqual([
      ["⌥⇧H", "Option Shift H"],
      ["⌃/", "Control Slash"],
    ]);
    expect(formatted(moveByChunk, "mac")).toEqual([
      ["⌥←", "Option Left Arrow"],
      ["⌥→", "Option Right Arrow"],
    ]);
  });

  test("elsewhere, with names joined by +", () => {
    expect(formatted(readAllCommand, "windows")).toEqual([
      ["Alt+Shift+R", "Alt Shift R"],
    ]);
    expect(formatted(showHelpKeyHandler, "other")).toEqual([
      ["Alt+Shift+H", "Alt Shift H"],
      ["Ctrl+/", "Control Slash"],
    ]);
    expect(formatted(moveByChunk, "other")).toEqual([
      ["Ctrl+←", "Control Left Arrow"],
      ["Ctrl+→", "Control Right Arrow"],
    ]);
  });

  test("Command, Meta and other named keys", () => {
    const keys = defineKeyHandler({
      keys: ["Mod+Enter", "Meta+Tab", "^", "Shift+Backspace"],
      help: { name: "Keys" },
      handle,
    });
    expect(formatted(keys, "mac")).toEqual([
      ["⌘↩", "Command Return"],
      ["⌘⇥", "Command Tab"],
      ["^", "Caret"],
      ["⇧⌫", "Shift Delete"],
    ]);
    expect(formatted(keys, "windows")).toEqual([
      ["Ctrl+Enter", "Control Enter"],
      ["Win+Tab", "Windows Tab"],
      ["^", "Caret"],
      ["Shift+Backspace", "Shift Backspace"],
    ]);
    expect(formatted(keys, "other")[1]).toEqual(["Meta+Tab", "Meta Tab"]);
  });
});

describe("listShorthands", () => {
  test("lists shorthands that describe themselves, with what's typed", () => {
    const shorthands = [
      defineShorthand({ match: "xx", replace: "×" }),
      defineShorthand({
        match: "deg",
        replace: "°",
        help: { name: "Degrees", section: "Units" },
      }),
      defineShorthand({
        match: { length: 1, test: () => false },
        replace: "",
        help: { name: "Never" },
      }),
    ];
    expect(listShorthands(shorthands)).toEqual([
      { name: "Degrees", section: "Units", typed: "deg" },
      { name: "Never" },
    ]);
  });

  test("every built-in shorthand but the −> alias describes itself", () => {
    const listed = listShorthands(helpOrder.shorthands);
    // `−>` makes an arrow like `->` but isn't listed, so → is listed once.
    const unlisted = helpOrder.shorthands.filter((s) => !s.help);
    expect(unlisted.map((s) => s.match)).toEqual(["−>"]);
    expect(listed).toHaveLength(helpOrder.shorthands.length - 1);
    expect(listed).toContainEqual({
      name: "Square root",
      section: "Structures",
      typed: "sqrt",
    });
    expect(listed).toContainEqual({
      name: "α",
      section: "Greek letters",
      typed: "alpha",
    });
    expect(listed).toContainEqual({
      name: "≤",
      section: "Symbols",
      typed: "<=",
    });
  });
});
