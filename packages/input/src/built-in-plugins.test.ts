import { describe, expect, test } from "vitest";
import {
  add,
  constant,
  le,
  multiply,
  integer,
  grouped,
  interval,
  symbol,
  tuple,
} from "@math-libraries/structs";
import {
  bead,
  brackets,
  chunkKeyHandlers,
  clipboardKeyHandlers,
  createState,
  defaultFunctionNameReader,
  absoluteValueParselet,
  commaParselet,
  decimalParselet,
  defaultBracketParselet,
  defaultLetterParselet,
  dotParselet,
  factorialParselet,
  finiteSetParselet,
  fractionParselet,
  implicitProductParselet,
  infinityParselet,
  integerParselet,
  leadingClosingBracketParselet,
  matrixParselet,
  minusParselet,
  missingLeftOperandParselet,
  mixedNumberParselet,
  obelusParselet,
  plusMinusParselet,
  plusParselet,
  radicalParselet,
  relationParselet,
  scriptParselet,
  systemParselet,
  timesParselet,
  unaryMinusParselet,
  unaryPlusMinusParselet,
  unmatchedClosingBracketParselet,
  defaults,
  deleteKeyHandlers,
  fraction,
  fractions,
  greekShorthands,
  handleKeyPress,
  integral,
  limit,
  mixedNumberReader,
  moveKeyHandlers,
  negativeReader,
  numberReader,
  piecewise,
  reviewKeyHandlers,
  scriptKeyHandlers,
  selectAll,
  slashFraction,
  slotArrayKeyHandlers,
  structureShorthands,
  sum,
  symbolShorthands,
  listShorthands,
  parseStructs,
  radicals,
  readAloud,
  resolvePlugins,
  tabKeyHandler,
  typeKeyHandlers,
  typing,
  undoKeyHandlers,
  type InputConfig,
  type Strand,
} from "./index.js";
import { caret, chars } from "./fixtures/index.js";

// The built-in plugins and the `defaults` preset (ADR 0029): every built-in
// feature as a plugin, which `defaults()` puts together.

/** An item without the `fallback` mark plugins give catch-alls. */
function unmarked(item: object): object {
  const copy: Record<string, unknown> = { ...item };
  delete copy.fallback;
  return copy;
}

const sameItems = (actual: readonly object[], expected: readonly object[]) =>
  expect(new Set(actual.map(unmarked))).toEqual(new Set(expected));

describe("defaults()", () => {
  const config = resolvePlugins([defaults()]);

  test("has every built-in bead type", () => {
    expect(config.beadTypes.map(({ name }) => name).sort()).toEqual([
      "char",
      "fraction",
      "integral",
      "limit",
      "matrix",
      "piecewise",
      "radical",
      "subsup",
      "sum",
      "system",
    ]);
  });

  test("has every built-in key handler, shorthand, parselet and run reader", () => {
    sameItems(config.keyHandlers, [
      ...moveKeyHandlers,
      ...chunkKeyHandlers,
      ...undoKeyHandlers,
      selectAll,
      ...clipboardKeyHandlers,
      ...reviewKeyHandlers,
      tabKeyHandler,
      ...slotArrayKeyHandlers,
      slashFraction,
      ...scriptKeyHandlers,
      ...deleteKeyHandlers,
      ...typeKeyHandlers,
    ]);
    sameItems(config.shorthands, [
      ...structureShorthands,
      ...greekShorthands,
      ...symbolShorthands,
    ]);
    // Every built-in parselet, and one unsupported-bead parselet for each
    // of sums, integrals, limits and piecewise functions.
    const builtIns = [
      decimalParselet,
      integerParselet,
      mixedNumberParselet,
      defaultLetterParselet,
      infinityParselet,
      missingLeftOperandParselet,
      unaryMinusParselet,
      unaryPlusMinusParselet,
      plusParselet,
      minusParselet,
      plusMinusParselet,
      timesParselet,
      dotParselet,
      obelusParselet,
      relationParselet,
      commaParselet,
      factorialParselet,
      implicitProductParselet,
      finiteSetParselet,
      defaultBracketParselet,
      absoluteValueParselet,
      leadingClosingBracketParselet,
      unmatchedClosingBracketParselet,
      fractionParselet,
      scriptParselet,
      radicalParselet,
      matrixParselet,
      systemParselet,
    ];
    const parselets = config.parselets ?? [];
    sameItems(
      parselets.filter(
        (parselet) => builtIns.includes(parselet) || "fallback" in parselet,
      ),
      builtIns,
    );
    expect(parselets).toHaveLength(builtIns.length + 4);
    sameItems(config.runReaders, [
      mixedNumberReader,
      numberReader,
      negativeReader,
      defaultFunctionNameReader,
    ]);
  });

  test.each([
    ["a sum", bead(sum)],
    ["an integral", bead(integral)],
    ["a limit", bead(limit)],
    ["a piecewise function", bead(piecewise, { separator: "," })],
  ])("parses %s as unsupported", (_, unsupported) => {
    expect(parseStructs([unsupported], config.parselets!, {}).issues).toEqual([
      {
        kind: "unsupported",
        range: { start: { path: [], gap: 0 }, end: { path: [], gap: 1 } },
      },
    ]);
  });
});

describe("defaults()'s priorities", () => {
  // Plugins later in `defaults` come first, so `greek` and `symbols`, last
  // for the help screen's order, come before every other plugin. Where
  // shorthands and parselets overlap, they still give what the built-in
  // lists did before plugins.
  const config = resolvePlugins([defaults()]);

  test.each([
    // A Greek letter whose name ends with another's ("eta").
    ["theta", "θ", symbol("θ")],
    ["beta", "β", symbol("β")],
    ["zeta", "ζ", symbol("ζ")],
    ["eta", "η", symbol("η")],
    ["pi", "π", constant("pi")],
    // "pi" is typed before "inf" can be.
    [
      "pinf",
      "πnf",
      multiply.implicit(constant("pi"), symbol("n"), symbol("f")),
    ],
    ["inf", "∞", constant("infinity")],
    ["2inf", "2∞", multiply.implicit(integer(2), constant("infinity"))],
    ["1+inf", "1+∞", add(integer(1), constant("infinity"))],
    ["x<=y", "x≤y", le(symbol("x"), symbol("y"))],
    ["<<=", "<≤", undefined],
    ["!==", "≠=", undefined],
    ["-->", "-→", undefined],
  ])("%s is typed as %s", (keys, text, parsed) => {
    let state = createState([]);
    for (const key of keys) {
      state = handleKeyPress(state, { key }, config, {
        platform: "other",
      })!.state;
    }
    expect(state.root).toEqual(chars(text));
    expect(parseStructs(state.root, config.parselets!, {}).result).toEqual(
      parsed,
    );
  });
});

/** The key handlers whose keys include `key`. */
function keyHandlersFor(config: InputConfig, key: string) {
  return config.keyHandlers.filter(({ keys }) =>
    keys?.some((entry) => entry === key),
  );
}

describe("turning a built-in plugin off removes everything it brings", () => {
  test("without fractions, there's no fraction bead type and no / key", () => {
    const config = resolvePlugins([defaults({ fractions: false })]);
    expect(config.beadTypes.map(({ name }) => name)).not.toContain("fraction");
    expect(keyHandlersFor(config, "/")).toEqual([]);
    expect(
      listShorthands(config.shorthands).filter(({ name }) =>
        /fraction/i.test(name),
      ),
    ).toEqual([]);
  });

  test("without greek, there are no Greek shorthands", () => {
    const config = resolvePlugins([defaults({ greek: false })]);
    const sections = listShorthands(config.shorthands).map(
      ({ section }) => section,
    );
    expect(sections).not.toContain("Greek letters");
    expect(sections).toContain("Symbols");
  });
});

describe("built-in plugin options", () => {
  test("fractions({ slashKey: false }) keeps the fraction but not the / key", () => {
    const config = resolvePlugins([
      defaults({ fractions: { slashKey: false } }),
    ]);
    expect(config.beadTypes.map(({ name }) => name)).toContain("fraction");
    expect(keyHandlersFor(config, "/")).toEqual([]);
  });

  test("fractions({ numerator }) decides what / puts in the numerator", () => {
    const config = resolvePlugins([
      typing(),
      fractions({ numerator: (_strand, gap) => gap }),
    ]);
    const state = { ...createState(chars("2x")), selection: caret(2) };
    expect(
      handleKeyPress(state, { key: "/" }, config, { platform: "other" })?.state
        .root,
    ).toEqual([
      ...chars("2x"),
      bead(fraction, {}, { numerator: [], denominator: [] }),
    ]);
  });

  /** The contents parsed with a config's parselets. */
  const parse = (config: InputConfig, contents: Strand) =>
    parseStructs(contents, config.parselets!, {}).result;

  test("letters({ constants }) chooses the constants", () => {
    const config = resolvePlugins([defaults({ letters: { constants: [] } })]);
    expect(parse(config, chars("e"))).toEqual(symbol("e"));
  });

  test("letters({ symbolNames }) parses and reads a name as one symbol", () => {
    const config = resolvePlugins([
      defaults({ letters: { symbolNames: ["cost"] } }),
    ]);
    expect(parse(config, chars("cost+1"))).toEqual(
      add(symbol("cost"), integer(1)),
    );
    const reading = {
      verbosity: "verbose" as const,
    };
    expect(readAloud(chars("cost"), config, reading)).toBe("cost");
  });

  test("letters({ functionNames }) reads the given function names", () => {
    const config = resolvePlugins([
      defaults({ letters: { functionNames: { sinh: "hyperbolic sine" } } }),
    ]);
    const reading = {
      verbosity: "verbose" as const,
    };
    expect(readAloud(chars("sinh"), config, reading)).toBe("hyperbolic sine");
  });

  test("brackets({ roundPair }) chooses what (a, b) is", () => {
    const config = resolvePlugins([
      defaults({ brackets: { roundPair: "interval" } }),
    ]);
    expect(parse(config, chars("(1,2)"))).toEqual(
      interval("(", integer(1), integer(2), ")"),
    );
    expect(parse(resolvePlugins([defaults()]), chars("(1,2)"))).toEqual(
      grouped(tuple(integer(1), integer(2))),
    );
  });
});

describe("requirements", () => {
  test("radicals requires typing, for cbrt's 3", () => {
    expect(() => resolvePlugins([radicals()])).toThrow(
      'The plugin "radicals" requires the plugin "typing".',
    );
  });

  test("brackets can be used on their own", () => {
    expect(() => resolvePlugins([brackets()])).not.toThrow();
  });
});
