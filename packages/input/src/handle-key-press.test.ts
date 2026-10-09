import { describe, expect, test } from "vitest";
import {
  char,
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineBeadType,
  defineInputConfig,
  defineKeyHandler,
  defineShorthand,
  fraction,
  handleKeyPress,
  type InputConfig,
  type InputOptions,
  type KeyHandler,
  type Shorthand,
} from "./index.js";
import { caret, chars } from "./fixtures/index.js";

function configWith(
  keyHandlers: readonly KeyHandler[],
  options?: InputOptions,
): InputConfig {
  return { beadTypes: defaultBeadTypes, keyHandlers, shorthands: [], options };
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
    const config = configWith(defaultKeyHandlers);
    expect(handleKeyPress(xy, { key: "ArrowRight" }, config)).toMatchObject({
      root: chars("xy"),
      selection: caret(1),
    });
    expect(
      handleKeyPress(xy, { key: "End", shift: true }, config),
    ).toMatchObject({
      root: chars("xy"),
      selection: { anchor: caret(0).anchor, head: caret(2).head },
    });
  });

  test("returns undefined for a key press no key handler takes", () => {
    const config = configWith(defaultKeyHandlers);
    expect(handleKeyPress(xy, { key: "r", ctrl: true }, config)).toBe(
      undefined,
    );
    expect(handleKeyPress(xy, { key: "F5" }, config)).toBe(undefined);
  });

  test("moves keys ignore presses with modifiers other than Shift", () => {
    const config = configWith(defaultKeyHandlers);
    for (const mod of ["ctrl", "alt", "meta"]) {
      expect(
        handleKeyPress(xy, { key: "ArrowRight", [mod]: true }, config),
        mod,
      ).toBe(undefined);
    }
  });

  test("a key handler placed before the built-ins overrides a move", () => {
    const toEnd = defineKeyHandler({
      name: "rightToEnd",
      keys: "ArrowRight",
      beadTypes: [],
      handle: (_press, state) => ({ ...state, selection: caret(2) }),
    });
    const config = configWith([toEnd, ...defaultKeyHandlers]);
    expect(
      handleKeyPress(xy, { key: "ArrowRight" }, config)?.selection,
    ).toEqual(caret(2));
    // Other keys still reach the built-ins.
    expect(handleKeyPress(xy, { key: "End" }, config)?.selection).toEqual(
      caret(2),
    );
  });

  test("a key handler that ignores a press passes it on", () => {
    const never = defineKeyHandler({
      name: "never",
      beadTypes: [],
      handle: () => undefined,
    });
    const config = configWith([never, ...defaultKeyHandlers]);
    expect(
      handleKeyPress(xy, { key: "ArrowRight" }, config)?.selection,
    ).toEqual(caret(1));
  });

  test("a key handler without keys sees every key press", () => {
    const seen: string[] = [];
    const spy = defineKeyHandler({
      name: "spy",
      beadTypes: [],
      handle: (press) => {
        seen.push(press.key);
        return undefined;
      },
    });
    const config = configWith([spy]);
    handleKeyPress(xy, { key: "q" }, config);
    handleKeyPress(xy, { key: "Enter", ctrl: true }, config);
    expect(seen).toEqual(["q", "Enter"]);
  });

  test("filtering a built-in out by name removes it", () => {
    const config = configWith(
      defaultKeyHandlers.filter((h) => h.name !== "move:ArrowRight"),
    );
    expect(handleKeyPress(xy, { key: "ArrowRight" }, config)).toBe(undefined);
    expect(handleKeyPress(xy, { key: "End" }, config)?.selection).toEqual(
      caret(2),
    );
  });

  test("a key handler builds its edit with the edit helpers it's given", () => {
    const bang = defineKeyHandler({
      name: "bang",
      keys: "!",
      beadTypes: [char],
      handle: (_press, state, { config, edit }) =>
        edit.insert(state, chars("!!"), config),
    });
    const config = configWith([bang]);
    const at1 = { ...xy, selection: caret(1) };
    expect(handleKeyPress(at1, { key: "!" }, config)).toMatchObject({
      root: chars("x!!y"),
      selection: caret(3),
    });
  });

  describe("keys", () => {
    const toEnd = (keys: string | string[]) =>
      defineKeyHandler({
        name: "toEnd",
        keys,
        beadTypes: [],
        handle: (_press, state) => ({ ...state, selection: caret(2) }),
      });
    const handled = (
      keys: string | string[],
      press: Parameters<typeof handleKeyPress>[1],
      options?: InputOptions,
    ) =>
      handleKeyPress(xy, press, configWith([toEnd(keys)], options)) !==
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
  });
});

describe("config validation", () => {
  test("throws on two bead types with the same name", () => {
    const another = defineBeadType({ name: "fraction" });
    const config: InputConfig = {
      beadTypes: [...defaultBeadTypes, another],
      keyHandlers: defaultKeyHandlers,
      shorthands: [],
    };
    expect(() => handleKeyPress(xy, { key: "ArrowRight" }, config)).toThrow(
      /"fraction"/,
    );
  });

  test("throws on a key handler declaring a bead type missing from the config", () => {
    const makesFractions = defineKeyHandler({
      name: "makesFractions",
      keys: "/",
      beadTypes: [fraction],
      handle: () => undefined,
    });
    const config: InputConfig = {
      beadTypes: defaultBeadTypes.filter((t) => t !== fraction),
      keyHandlers: [makesFractions, ...defaultKeyHandlers],
      shorthands: [],
    };
    expect(() => handleKeyPress(xy, { key: "ArrowRight" }, config)).toThrow(
      /makesFractions.*"fraction"/,
    );
  });

  test("accepts a key handler whose bead types are all in the config", () => {
    const makesFractions = defineKeyHandler({
      name: "makesFractions",
      keys: "/",
      beadTypes: [fraction],
      handle: () => undefined,
    });
    const config = configWith([makesFractions, ...defaultKeyHandlers]);
    expect(handleKeyPress(xy, { key: "ArrowRight" }, config)).toBeDefined();
  });

  test("throws on two key handlers with the same name", () => {
    const again = defineKeyHandler({
      name: "undo",
      keys: "u",
      beadTypes: [],
      handle: () => undefined,
    });
    const config = configWith([again, ...defaultKeyHandlers]);
    expect(() => handleKeyPress(xy, { key: "ArrowRight" }, config)).toThrow(
      /key handlers are named "undo"/,
    );
  });
});

describe("defining a config", () => {
  const shorthand = (name: string, match: string) =>
    defineShorthand({ name, match, replace: "∞", beadTypes: [char] });
  const withShorthands = (...shorthands: Shorthand[]): InputConfig => ({
    beadTypes: defaultBeadTypes,
    keyHandlers: defaultKeyHandlers,
    shorthands,
  });

  test("throws as the config is defined, before any key press", () => {
    const shorthands = [shorthand("inf", "inf"), shorthand("long", "infinity")];
    expect(() => defineInputConfig(withShorthands(...shorthands))).toThrow(
      /"inf".*"long"/,
    );
  });

  test("gives back a config that handles key presses", () => {
    const config = defineInputConfig(configWith(defaultKeyHandlers));
    expect(handleKeyPress(xy, { key: "ArrowRight" }, config)).toMatchObject({
      selection: caret(1),
    });
  });

  test("throws on two shorthands with the same name", () => {
    const shorthands = [shorthand("inf", "inf"), shorthand("inf", "oo")];
    expect(() => defineInputConfig(withShorthands(...shorthands))).toThrow(
      /shorthands are named "inf"/,
    );
  });
});
