import { describe, expect, test } from "vitest";
import {
  bead,
  char,
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineKeyHandler,
  defineShorthand,
  fraction,
  handleKeyPress,
  insert,
  radical,
  subsup,
  type Bead,
  type InputConfig,
  type InputState,
  type KeyHandler,
  type KeyPress,
  type Shorthand,
} from "./index.js";
import { caret, chars, inSlot } from "./fixtures/index.js";

// Input authors' own shorthands, through `handleKeyPress`. The built-in
// shorthands are in the editing scenarios.

/** A config with the shorthands, and the key handlers before the built-ins. */
function configWith(
  shorthands: readonly Shorthand[],
  keyHandlers: readonly KeyHandler[] = [],
): InputConfig {
  return {
    beadTypes: defaultBeadTypes,
    keyHandlers: [...keyHandlers, ...defaultKeyHandlers],
    shorthands,
    options: { platform: "other" },
  };
}

/** Presses each key in turn, expecting every press to be handled. */
function pressAll(
  state: InputState,
  presses: (string | KeyPress)[],
  config: InputConfig,
): InputState {
  for (const p of presses) {
    const next = handleKeyPress(
      state,
      typeof p === "string" ? { key: p } : p,
      config,
    );
    expect(next, JSON.stringify(p)).toBeDefined();
    state = next!;
  }
  return state;
}

/** Types each character of `text` in turn. */
const typing = (text: string) => [...text];

describe("string shorthands", () => {
  test("a string shorthand is replaced as soon as it's typed", () => {
    const pi = defineShorthand({
      name: "pi",
      match: "pi",
      replace: "π",
      beadTypes: [char],
    });
    const state = pressAll(createState([]), typing("2pi"), configWith([pi]));
    expect(state).toMatchObject({ root: chars("2π"), selection: caret(2) });
  });

  test("the caret lands where the shorthand says, within the replacement", () => {
    const rt = defineShorthand({
      name: "rt",
      match: "rt",
      replace: [bead(radical)],
      caret: { path: [{ bead: 0, slot: "radicand" }], gap: 0 },
      beadTypes: [radical],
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
      name: "typeHalf",
      keys: "!",
      beadTypes: [fraction, char],
      handle: (_press, state, { config }) => insert(state, [half], config),
    });
    const halfSign = defineShorthand({
      name: "half",
      match: [...chars("x"), half],
      replace: "x½",
      beadTypes: [char],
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
    name: "letterDigit",
    match: {
      length: 2,
      test: ([letter, digit]) =>
        isLetter(letter!) && isDigit(digit!) && { letter, digit },
    },
    replace: ({ letter, digit }) => [
      letter!,
      bead(subsup, {}, { sub: [digit!] }),
    ],
    beadTypes: [subsup],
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
      name: "x2",
      match: "x2y",
      replace: "!",
      beadTypes: [char],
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
        name,
        match: { length, test: () => true },
        replace: name,
        beadTypes: [char],
      });
    const config = configWith([make("A", 1), make("B", 2), make("C", 2)]);
    expect(pressAll(createState([]), typing("xy"), config).root).toEqual(
      chars("B"),
    );
  });
});

describe("holding back", () => {
  const psi = defineShorthand({
    name: "psi",
    match: "psi",
    replace: "ψ",
    beadTypes: [char],
  });
  const epsilon = defineShorthand({
    name: "epsilon",
    match: "epsilon",
    replace: "ε",
    beadTypes: [char],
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
    name: "pi",
    match: "pi",
    replace: "π",
    beadTypes: [char],
  });
  const typeQuietly = (settings: {
    shorthands?: boolean;
    undo?: "none";
    override?: boolean;
  }) =>
    defineKeyHandler({
      name: "typeQuietly",
      keys: "i",
      beadTypes: [char],
      undo: settings.undo,
      shorthands: settings.shorthands,
      handle: (press, state, { config }) => {
        const next = insert(state, [bead(char, { value: "i" })], config);
        return settings.override === undefined
          ? next
          : { state: next, shorthands: settings.override };
      },
    });

  test("a key handler can turn shorthands off for its edits", () => {
    const config = configWith([pi], [typeQuietly({ shorthands: false })]);
    expect(pressAll(createState([]), typing("pi"), config).root).toEqual(
      chars("pi"),
    );
  });

  test("an edit that records no undo step doesn't trigger shorthands", () => {
    const config = configWith([pi], [typeQuietly({ undo: "none" })]);
    expect(pressAll(createState([]), typing("pi"), config).root).toEqual(
      chars("pi"),
    );
  });

  test("one edit can override its key handler's shorthand setting", () => {
    const config = configWith(
      [pi],
      [typeQuietly({ undo: "none", override: true })],
    );
    expect(pressAll(createState([]), typing("pi"), config).root).toEqual(
      chars("π"),
    );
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
    const config: InputConfig = {
      ...configWith([pi]),
      options: { platform: "other", backspaceAndDelete: "delete" },
    };
    const root = [bead(radical, {}, { radicand: chars("pi") })];
    const state = pressAll(
      { ...createState(root), selection: caret(2, inSlot(0, "radicand")) },
      ["Delete"],
      config,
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

  test("a shorthand creating a bead it didn't declare throws", () => {
    const sloppy = defineShorthand({
      name: "sloppy",
      match: "rt",
      replace: [bead(radical)],
      beadTypes: [],
    });
    expect(() =>
      pressAll(createState([]), typing("rt"), configWith([sloppy])),
    ).toThrow(/shorthand "sloppy".*"radical"/);
  });
});

describe("config validation", () => {
  const inf = defineShorthand({
    name: "inf",
    match: "inf",
    replace: "∞",
    beadTypes: [char],
  });

  test("a shorthand that's a prefix of another throws", () => {
    const infinity = defineShorthand({
      name: "infinity",
      match: "infinity",
      replace: "∞",
      beadTypes: [char],
    });
    expect(() =>
      handleKeyPress(
        createState([]),
        { key: "x" },
        configWith([inf, infinity]),
      ),
    ).toThrow(/"inf".*"infinity"/);
  });

  test("a shorthand declaring a bead type that isn't in the config throws", () => {
    const config: InputConfig = {
      beadTypes: [char],
      keyHandlers: defaultKeyHandlers.filter((h) =>
        h.beadTypes.every((type) => type === char),
      ),
      shorthands: [
        defineShorthand({
          name: "sqrt",
          match: "sqrt",
          replace: [bead(radical)],
          beadTypes: [radical],
        }),
      ],
    };
    expect(() => handleKeyPress(createState([]), { key: "x" }, config)).toThrow(
      /"sqrt".*"radical"/,
    );
  });
});
