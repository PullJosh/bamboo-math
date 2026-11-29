import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  defineBead,
  defineKeyHandler,
  definePlugin,
  defineShorthand,
  handleKeyPress,
  resolvePlugins,
  type InputConfig,
  type KeyHandler,
  type Shorthand,
} from "./index.js";
import { type InputContext } from "./config.js";
import { type KeyEntry } from "./key-press.js";
import { type PluginContents } from "./plugin.js";
import { bead, fraction } from "@math-libraries/strands";
import { moveRight } from "./plugins/editing/move.js";
import { undo } from "./plugins/editing/undo.js";
import { fractionBead } from "./plugins/fractions/index.js";
import { chars } from "./fixtures/index.js";
import { caret } from "./fixtures/scenarios.js";

const builtIns = resolvePlugins([defaults()]);

/** A config of one plugin: the built-in bead types, and `contents`. */
function configOf(contents: PluginContents): InputConfig {
  return resolvePlugins([
    definePlugin("test", () => ({ beads: builtIns.beadTypes, ...contents }))(),
  ]);
}

/** The built-in bead types with only these key handlers, in this order. */
function configWith(keyHandlers: readonly KeyHandler[]): InputConfig {
  return configOf({ keyHandlers });
}

const xy = createState(chars("xy"));

describe("handleKeyPress", () => {
  test("createState puts the caret at the start of the root strand, with empty history", () => {
    expect(createState(chars("xy"))).toEqual({
      root: chars("xy"),
      selection: caret(0),
      history: { undo: [], redo: [] },
    });
  });

  test("moves the selection with the built-in key handlers", () => {
    const config = configWith(builtIns.keyHandlers);
    expect(
      handleKeyPress(xy, { key: "ArrowRight" }, config, { platform: "other" })
        ?.state,
    ).toMatchObject({
      root: chars("xy"),
      selection: caret(1),
    });
    expect(
      handleKeyPress(xy, { key: "End", shift: true }, config, {
        platform: "other",
      })?.state,
    ).toMatchObject({
      root: chars("xy"),
      selection: { anchor: caret(0).anchor, head: caret(2).head },
    });
  });

  test("returns undefined for a key press no key handler takes", () => {
    const config = configWith(builtIns.keyHandlers);
    expect(
      handleKeyPress(xy, { key: "r", ctrl: true }, config, {
        platform: "other",
      }),
    ).toBe(undefined);
    expect(
      handleKeyPress(xy, { key: "F5" }, config, { platform: "other" }),
    ).toBe(undefined);
  });

  test("moves keys ignore presses with modifiers other than Shift", () => {
    // Without the chunk keys, which take Ctrl+Right.
    const config = configWith([moveRight]);
    for (const mod of ["ctrl", "alt", "meta"]) {
      expect(
        handleKeyPress(xy, { key: "ArrowRight", [mod]: true }, config, {
          platform: "other",
        }),
        mod,
      ).toBe(undefined);
    }
  });

  test("a key handler placed before the built-ins overrides a move", () => {
    const toEnd = defineKeyHandler({
      keys: "ArrowRight",
      handle: (_press, tx) => tx.select(caret(2)),
    });
    const config = configWith([toEnd, ...builtIns.keyHandlers]);
    expect(
      handleKeyPress(xy, { key: "ArrowRight" }, config, { platform: "other" })
        ?.state.selection,
    ).toEqual(caret(2));
    // Other keys still reach the built-ins.
    expect(
      handleKeyPress(xy, { key: "End" }, config, { platform: "other" })?.state
        .selection,
    ).toEqual(caret(2));
  });

  test("a key handler that takes no action passes the press on", () => {
    const never = defineKeyHandler({
      handle: () => {},
    });
    const config = configWith([never, ...builtIns.keyHandlers]);
    expect(
      handleKeyPress(xy, { key: "ArrowRight" }, config, { platform: "other" })
        ?.state.selection,
    ).toEqual(caret(1));
  });

  test("a key handler without keys sees every key press", () => {
    const seen: string[] = [];
    const spy = defineKeyHandler({
      handle: (press) => {
        seen.push(press.key);
      },
    });
    const config = configWith([spy]);
    handleKeyPress(xy, { key: "q" }, config, { platform: "other" });
    handleKeyPress(xy, { key: "Enter", ctrl: true }, config, {
      platform: "other",
    });
    expect(seen).toEqual(["q", "Enter"]);
  });

  test("filtering a built-in out by reference removes it", () => {
    const config = configWith(
      builtIns.keyHandlers.filter((h) => h !== moveRight),
    );
    expect(
      handleKeyPress(xy, { key: "ArrowRight" }, config, { platform: "other" }),
    ).toBe(undefined);
    expect(
      handleKeyPress(xy, { key: "End" }, config, { platform: "other" })?.state
        .selection,
    ).toEqual(caret(2));
  });

  test("a key handler edits with the actions of its transaction", () => {
    const bang = defineKeyHandler({
      keys: "!",
      handle: (_press, tx) => tx.insert(chars("!!")),
    });
    const config = configWith([bang]);
    const at1 = { ...xy, selection: caret(1) };
    expect(
      handleKeyPress(at1, { key: "!" }, config, { platform: "other" })?.state,
    ).toMatchObject({
      root: chars("x!!y"),
      selection: caret(3),
    });
  });

  describe("keys", () => {
    const toEnd = (keys: KeyEntry | KeyEntry[]) =>
      defineKeyHandler({
        keys,
        handle: (_press, tx) => tx.select(caret(2)),
      });
    const handled = (
      keys: KeyEntry | KeyEntry[],
      press: Parameters<typeof handleKeyPress>[1],
      context: InputContext = { platform: "other" },
    ) =>
      handleKeyPress(xy, press, configWith([toEnd(keys)]), context) !==
      undefined;

    test("Mod is Meta on a Mac", () => {
      const mac = { platform: "mac" } as const;
      expect(handled("Mod+z", { key: "z", meta: true }, mac)).toBe(true);
      expect(handled("Mod+z", { key: "z", ctrl: true }, mac)).toBe(false);
      expect(handled("Mod+z", { key: "z" }, mac)).toBe(false);
    });

    test("Mod is Ctrl elsewhere", () => {
      const other = { platform: "other" } as const;
      expect(handled("Mod+z", { key: "z", ctrl: true }, other)).toBe(true);
      expect(handled("Mod+z", { key: "z", meta: true }, other)).toBe(false);
      expect(handled("Mod+z", { key: "z" }, other)).toBe(false);
    });

    test("modifiers that aren't written must not be held", () => {
      const other = { platform: "other" } as const;
      expect(
        handled("Mod+z", { key: "Z", ctrl: true, shift: true }, other),
      ).toBe(false);
      expect(
        handled("Mod+Shift+z", { key: "Z", ctrl: true, shift: true }, other),
      ).toBe(true);
      expect(handled("Enter", { key: "Enter", shift: true })).toBe(false);
      expect(handled("Enter", { key: "Enter", alt: true })).toBe(false);
    });

    test("a character key matches with the modifiers that type it", () => {
      expect(handled("^", { key: "^", shift: true })).toBe(true);
      expect(handled("π", { key: "π", alt: true })).toBe(true);
      // Ctrl+Alt is AltGr on Windows.
      expect(handled("{", { key: "{", ctrl: true, alt: true })).toBe(true);
      expect(handled("/", { key: "/", ctrl: true })).toBe(false);
      expect(handled("/", { key: "/", meta: true })).toBe(false);
    });

    test("a key handler can listen to several keys", () => {
      expect(handled(["a", "b"], { key: "b" })).toBe(true);
      expect(handled(["a", "b"], { key: "c" })).toBe(false);
    });

    test("+ can be a key", () => {
      expect(handled("+", { key: "+", shift: true })).toBe(true);
      expect(handled("Ctrl++", { key: "+", ctrl: true })).toBe(true);
    });

    test("a key can be the physical key, named as in KeyboardEvent.code", () => {
      const mac = { platform: "mac" } as const;
      // Option turns R into "‰" on a Mac, so only the physical key matches.
      const optionShiftR = { key: "‰", code: "KeyR", alt: true, shift: true };
      expect(handled("Alt+Shift+KeyR", optionShiftR, mac)).toBe(true);
      expect(handled("Alt+Shift+r", optionShiftR, mac)).toBe(false);
      const altShiftR = { key: "R", code: "KeyR", alt: true, shift: true };
      expect(handled("Alt+Shift+KeyR", altShiftR)).toBe(true);
    });

    describe("a key entry with keys for a Mac", () => {
      const byWord = { key: "Ctrl+ArrowRight", mac: "Alt+ArrowRight" };
      const ctrlRight = { key: "ArrowRight", ctrl: true };
      const altRight = { key: "ArrowRight", alt: true };

      test("uses mac on a Mac", () => {
        const mac = { platform: "mac" } as const;
        expect(handled(byWord, altRight, mac)).toBe(true);
        expect(handled(byWord, ctrlRight, mac)).toBe(false);
      });

      test("uses key elsewhere", () => {
        const other = { platform: "other" } as const;
        expect(handled(byWord, ctrlRight, other)).toBe(true);
        expect(handled(byWord, altRight, other)).toBe(false);
      });

      test("uses key on a Mac when it has no mac", () => {
        const mac = { platform: "mac" } as const;
        expect(handled({ key: "Ctrl+ArrowRight" }, ctrlRight, mac)).toBe(true);
      });

      test("can be listed with key strings", () => {
        const other = { platform: "other" } as const;
        expect(handled(["Tab", byWord], ctrlRight, other)).toBe(true);
        expect(handled(["Tab", byWord], { key: "Tab" }, other)).toBe(true);
      });
    });

    test("a physical key matches with exactly the modifiers written", () => {
      const mac = { platform: "mac" } as const;
      expect(
        handled("Alt+Shift+KeyR", { key: "®", code: "KeyR", alt: true }, mac),
      ).toBe(false);
      expect(handled("KeyR", { key: "R", code: "KeyR", shift: true })).toBe(
        false,
      );
      expect(handled("KeyR", { key: "r", code: "KeyR" })).toBe(true);
      expect(handled("KeyR", { key: "r" })).toBe(false);
    });
  });
});

describe("config validation", () => {
  test("throws on two bead types with the same name", () => {
    const another = defineBead({
      ...fractionBead,
      name: "fraction",
    });
    const other = definePlugin("other", () => ({ beads: [another] }));
    expect(() => resolvePlugins([defaults(), other()])).toThrow(/"fraction"/);
  });

  test("throws on an edit that creates a bead of a bead type missing from the config", () => {
    const makesFractions = defineKeyHandler({
      keys: "/",
      handle: (_press, tx) => tx.insert([bead(fraction)]),
    });
    const config = resolvePlugins([
      definePlugin("test", () => ({
        beads: builtIns.beadTypes.filter((t) => t.name !== fraction.name),
        keyHandlers: [makesFractions, ...builtIns.keyHandlers],
      }))(),
    ]);
    expect(
      handleKeyPress(xy, { key: "ArrowRight" }, config, { platform: "other" }),
    ).toBeDefined();
    expect(() =>
      handleKeyPress(xy, { key: "/" }, config, { platform: "other" }),
    ).toThrow(/bead type "fraction" isn't in the config/);
  });

  test("throws on the same key handler listed twice", () => {
    expect(() => configWith([undo, ...builtIns.keyHandlers])).toThrow(
      /same key handler is listed twice/,
    );
  });
});

describe("combining plugins into a config", () => {
  const shorthand = (match: string) => defineShorthand({ match, replace: "∞" });
  const withShorthands = (...shorthands: Shorthand[]): InputConfig =>
    configOf({ keyHandlers: builtIns.keyHandlers, shorthands });

  test("throws as the plugins are combined, before any key press", () => {
    const shorthands = [shorthand("inf"), shorthand("infinity")];
    expect(() => withShorthands(...shorthands)).toThrow(/"inf".*"infinity"/);
  });

  test("gives back a config that handles key presses", () => {
    const config = configWith(builtIns.keyHandlers);
    expect(
      handleKeyPress(xy, { key: "ArrowRight" }, config, { platform: "other" })
        ?.state,
    ).toMatchObject({
      selection: caret(1),
    });
  });

  test("throws on two shorthands with the same match", () => {
    const shorthands = [shorthand("inf"), shorthand("inf")];
    expect(() => withShorthands(...shorthands)).toThrow(
      /"inf" is a prefix of the shorthand "inf"/,
    );
  });
});
