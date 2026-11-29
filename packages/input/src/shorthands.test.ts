import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  defineKeyHandler,
  definePlugin,
  defineShorthand,
  handleKeyPress,
  resolvePlugins,
  type InputConfig,
  type InputState,
  type KeyHandler,
  type Preferences,
  type Shorthand,
} from "./index.js";
import { type KeyPress } from "./key-press.js";
import {
  bead,
  char,
  fraction,
  radical,
  subsup,
  type Bead,
} from "@math-libraries/strands";
import { typeCharacter } from "./plugins/typing/key-handlers.js";
import { charBead } from "./plugins/typing/index.js";
import { chars } from "./fixtures/index.js";
import { caret, inSlot } from "./fixtures/scenarios.js";

// Input authors' own shorthands, through `handleKeyPress`. The built-in
// shorthands are in the editing scenarios.

const builtIns = resolvePlugins([defaults()]);

/**
 * A config with the shorthands, and the key handlers before those of
 * `defaults()`.
 */
function configWith(
  shorthands: readonly Shorthand[],
  keyHandlers: readonly KeyHandler[] = [],
): InputConfig {
  return resolvePlugins([
    definePlugin("test", () => ({
      beads: builtIns.beadTypes,
      keyHandlers: [...keyHandlers, ...builtIns.keyHandlers],
      shorthands,
    }))(),
  ]);
}

/** Presses each key in turn, expecting every press to be handled. */
function pressAll(
  state: InputState,
  presses: (string | KeyPress)[],
  config: InputConfig,
  preferences: Partial<Preferences> = {},
): InputState {
  for (const p of presses) {
    const next = handleKeyPress(
      state,
      typeof p === "string" ? { key: p } : p,
      config,
      { platform: "other", preferences },
    );
    expect(next, JSON.stringify(p)).toBeDefined();
    state = next!.state;
  }
  return state;
}

/** Types each character of `text` in turn. */
const typing = (text: string) => [...text];

describe("string shorthands", () => {
  test("a string shorthand is replaced as soon as it's typed", () => {
    const pi = defineShorthand({
      match: "pi",
      replace: "π",
    });
    const state = pressAll(createState([]), typing("2pi"), configWith([pi]));
    expect(state).toMatchObject({ root: chars("2π"), selection: caret(2) });
  });

  test("the caret lands where the shorthand says, within the replacement", () => {
    const rt = defineShorthand({
      match: "rt",
      replace: [bead(radical)],
      caret: { path: [{ bead: 0, slot: "radicand" }], gap: 0 },
    });
    const state = pressAll(createState([]), typing("xrt"), configWith([rt]));
    expect(state).toMatchObject({
      root: [...chars("x"), bead(radical)],
      selection: caret(0, inSlot(1, "radicand")),
    });
  });
});

describe("bead-list shorthands", () => {
  test("a list of beads, structures included, is matched deeply", () => {
    const half = bead(
      fraction,
      {},
      { numerator: chars("1"), denominator: chars("2") },
    );
    const typeHalf = defineKeyHandler({
      keys: "!",
      handle: (_press, tx) => tx.insert([half], { applyShorthands: true }),
    });
    const halfSign = defineShorthand({
      match: [...chars("x"), half],
      replace: "x½",
    });
    const config = configWith([halfSign], [typeHalf]);
    const state = pressAll(createState([]), ["y", "!", "x", "!"], config);
    expect(state).toMatchObject({
      root: [...chars("y"), half, ...chars("x½")],
      selection: caret(4),
    });
  });
});

describe("function shorthands", () => {
  const isLetter = (b: Bead) =>
    b.type === "char" && /^[a-z]$/.test(b.properties.value as string);
  const isDigit = (b: Bead) =>
    b.type === "char" && /^[0-9]$/.test(b.properties.value as string);
  const letterDigit = defineShorthand({
    match: {
      length: 2,
      test: ([letter, digit]) =>
        isLetter(letter!) && isDigit(digit!) && { letter, digit },
    },
    replace: ({ letter, digit }) => [
      letter!,
      bead(subsup, {}, { sub: [digit!] }),
    ],
  });

  test("a function match passes its details to the replacement", () => {
    const state = pressAll(
      createState([]),
      typing("a1"),
      configWith([letterDigit]),
    );
    expect(state).toMatchObject({
      root: [...chars("a"), bead(subsup, {}, { sub: chars("1") })],
      selection: caret(2),
    });
  });

  test("a function match is never held back, nor collides with others", () => {
    const x2 = defineShorthand({
      match: "x2y",
      replace: "!",
    });
    const state = pressAll(
      createState([]),
      typing("x2"),
      configWith([x2, letterDigit]),
    );
    expect(state.root).toEqual([
      ...chars("x"),
      bead(subsup, {}, { sub: chars("2") }),
    ]);
  });

  test("of shorthands completing at once, the longest wins, then the first", () => {
    const make = (name: string, length: number) =>
      defineShorthand({
        match: { length, test: () => true },
        replace: name,
      });
    const config = configWith([make("A", 1), make("B", 2), make("C", 2)]);
    expect(pressAll(createState([]), typing("xy"), config).root).toEqual(
      chars("B"),
    );
  });
});

describe("holding back", () => {
  const psi = defineShorthand({
    match: "psi",
    replace: "ψ",
  });
  const epsilon = defineShorthand({
    match: "epsilon",
    replace: "ε",
  });
  const config = configWith([psi, epsilon]);

  test("a shorthand inside a longer one being typed is held back", () => {
    expect(pressAll(createState([]), typing("epsilon"), config).root).toEqual(
      chars("ε"),
    );
  });

  test("a held-back shorthand never fires later", () => {
    expect(pressAll(createState([]), typing("epsix"), config).root).toEqual(
      chars("epsix"),
    );
  });
});

describe("which edits trigger shorthands", () => {
  const pi = defineShorthand({
    match: "pi",
    replace: "π",
  });
  /** Types "i" with the given insert options. */
  const typeI = (options: { applyShorthands?: boolean }) =>
    defineKeyHandler({
      keys: "i",
      handle: (_press, tx) => tx.insert([bead(char, { value: "i" })], options),
    });

  test("an insert that doesn't ask for shorthands doesn't trigger them", () => {
    const config = configWith([pi], [typeI({})]);
    expect(pressAll(createState([]), typing("pi"), config).root).toEqual(
      chars("pi"),
    );
  });

  test("an insert that asks for shorthands triggers them", () => {
    const config = configWith([pi], [typeI({ applyShorthands: true })]);
    expect(pressAll(createState([]), typing("pi"), config).root).toEqual(
      chars("π"),
    );
  });

  test("shorthands are checked once the transaction ends, not after the insert", () => {
    const seen: unknown[] = [];
    const typeThenLook = defineKeyHandler({
      keys: "i",
      handle: (_press, tx) => {
        tx.insert([bead(char, { value: "i" })], { applyShorthands: true });
        seen.push(tx.state.root);
      },
    });
    const config = configWith([pi], [typeThenLook]);
    const state = pressAll(createState([]), typing("pi"), config);
    expect(state.root).toEqual(chars("π"));
    expect(seen).toEqual([chars("pi")]);
  });

  test("Backspace leaving a match before the caret doesn't trigger it", () => {
    const state = pressAll(
      createState(chars("pix")),
      ["End", "Backspace"],
      configWith([pi]),
    );
    expect(state).toMatchObject({ root: chars("pi"), selection: caret(2) });
  });

  test("Delete unwrapping a bead around a match doesn't trigger it", () => {
    const config = configWith([pi]);
    const root = [bead(radical, {}, { radicand: chars("pi") })];
    const state = pressAll(
      { ...createState(root), selection: caret(2, inSlot(0, "radicand")) },
      ["Delete"],
      config,
      { backspaceAndDelete: "delete" },
    );
    expect(state).toMatchObject({ root: chars("pi"), selection: caret(2) });
  });

  test("moving the caret to just after a match doesn't trigger it", () => {
    const state = pressAll(
      { ...createState(chars("pi")), selection: caret(1) },
      ["ArrowRight"],
      configWith([pi]),
    );
    expect(state).toMatchObject({ root: chars("pi"), selection: caret(2) });
  });
});

describe("config validation", () => {
  const inf = defineShorthand({
    match: "inf",
    replace: "∞",
  });
  /** Plugins with only chars, typed, and `shorthand`. */
  const charsWith = (shorthand: Shorthand) =>
    resolvePlugins([
      definePlugin("test", () => ({
        beads: [charBead],
        keyHandlers: [typeCharacter],
        shorthands: [shorthand],
      }))(),
    ]);

  test("a shorthand that's a prefix of another throws as plugins combine", () => {
    const infinity = defineShorthand({
      match: "infinity",
      replace: "∞",
    });
    expect(() => configWith([inf, infinity])).toThrow(/"inf".*"infinity"/);
  });

  test("a string shorthand replacing its match with an unknown bead type throws as plugins combine", () => {
    const sqrt = defineShorthand({ match: "sqrt", replace: [bead(radical)] });
    expect(() => charsWith(sqrt)).toThrow(
      /bead type "radical" isn't in the config/,
    );
  });

  test("a shorthand matching with a function is checked as it fires", () => {
    const config = charsWith(
      defineShorthand({
        match: { length: 1, test: ([b]) => b?.type === "char" },
        replace: () => [bead(radical)],
      }),
    );
    expect(() =>
      handleKeyPress(createState([]), { key: "x" }, config, {
        platform: "other",
      }),
    ).toThrow(/bead type "radical" isn't in the config/);
  });

  test("the same shorthand listed twice throws as plugins combine", () => {
    expect(() => configWith([inf, inf])).toThrow(
      /same shorthand is listed twice/,
    );
  });

  test("built-in shorthands are removed by turning their plugin off", () => {
    const config = configWith(
      resolvePlugins([defaults({ greek: false })]).shorthands,
    );
    expect(pressAll(createState([]), typing("pi"), config).root).toEqual(
      chars("pi"),
    );
  });
});
