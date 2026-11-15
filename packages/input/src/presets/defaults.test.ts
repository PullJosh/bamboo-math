import { describe, expect, test } from "vitest";
import * as api from "../index.js";
import {
  add,
  constant,
  fraction as fractionStruct,
  integer,
  le,
  multiply,
  symbol,
} from "@math-libraries/structs";
import {
  absoluteValueParselet,
  bead,
  charBead,
  checkKnownBeadTypes,
  chunkKeyHandlers,
  clipboardKeyHandlers,
  commaParselet,
  createState,
  decimalParselet,
  defaultBracketParselet,
  defaultNameParselet,
  defaultParselets,
  defaults,
  deleteKeyHandlers,
  dotParselet,
  factorialParselet,
  finiteSetParselet,
  fractionBead,
  fractionParselet,
  greekShorthands,
  handleKeyPress,
  implicitProductParselet,
  integerParselet,
  integral,
  integralBead,
  leadingClosingBracketParselet,
  limit,
  limitBead,
  listShorthands,
  matrixBead,
  matrixParselet,
  minusParselet,
  missingLeftOperandParselet,
  mixedNumberParselet,
  mixedNumberReader,
  moveKeyHandlers,
  negativeReader,
  numberReader,
  obelusParselet,
  parseStructs,
  piecewise,
  piecewiseBead,
  plusMinusParselet,
  plusParselet,
  radicalBead,
  radicalParselet,
  relationParselet,
  resolvePlugins,
  reviewKeyHandlers,
  scriptKeyHandlers,
  scriptParselet,
  selectAll,
  slashFraction,
  slotArrayKeyHandlers,
  structureShorthands,
  subsupBead,
  sum,
  sumBead,
  symbolShorthands,
  systemBead,
  systemParselet,
  tabKeyHandler,
  timesParselet,
  typing,
  unaryMinusParselet,
  unaryPlusMinusParselet,
  undoKeyHandlers,
  unmatchedClosingBracketParselet,
  unsupportedBeadParselet,
  type BeadType,
  type InputConfig,
  type SlotNames,
  type Strand,
} from "../index.js";
import { defaultNameReader } from "../plugins/names/index.js";
import { chars, examples } from "../fixtures/index.js";

// The `defaults` preset (ADR 0029): every built-in feature as a plugin, which
// `defaults()` puts together, and every built-in bead type's definition, made
// with the public `defineBead`, carrying its built-in drawing and reading. The
// plain bead types stay in `strands` for servers, which parse without drawing.

/** An item without the `fallback` mark plugins give catch-alls. */
function unmarked(item: object): object {
  const copy: Record<string, unknown> = { ...item };
  delete copy.fallback;
  return copy;
}

const sameItems = (actual: readonly object[], expected: readonly object[]) =>
  expect(new Set(actual.map(unmarked))).toEqual(
    new Set(expected.map(unmarked)),
  );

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
      ...typing().keyHandlers!,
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
      defaultNameParselet,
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
      defaultNameReader,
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
    ["-->", "−→", undefined],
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

/** What these tests look at in a bead definition, whatever its bead type. */
type Definition = BeadType & {
  render: unknown;
  read: { name: string; slots?: unknown; speech?: unknown };
};

/** The plain built-in bead types, from `strands`. */
const plainBeadTypes: readonly BeadType[] = [
  api.char,
  api.fraction,
  api.subsup,
  api.radical,
  api.matrix,
  api.sum,
  api.integral,
  api.limit,
  api.piecewise,
  api.system,
];

const definitions: [string, Definition][] = [
  ["char", charBead],
  ["fraction", fractionBead],
  ["subsup", subsupBead],
  ["radical", radicalBead],
  ["matrix", matrixBead],
  ["sum", sumBead],
  ["integral", integralBead],
  ["limit", limitBead],
  ["piecewise", piecewiseBead],
  ["system", systemBead],
];

describe("built-in bead definitions", () => {
  test("there's one for every built-in bead type", () => {
    expect(definitions.map(([name]) => name).sort()).toEqual(
      plainBeadTypes.map((type) => type.name).sort(),
    );
  });

  test.each(definitions)(
    "%s is the built-in bead type, drawn and read",
    (name, definition) => {
      const plain = plainBeadTypes.find((type) => type.name === name)!;
      expect(definition.name).toBe(name);
      expect(definition.layout).toEqual(plain.layout);
      expect(definition.properties).toBe(plain.properties);
      expect(definition.render).toBeTypeOf("function");
      expect(definition.read.name).toBeTypeOf("string");
    },
  );

  test.each(definitions)(
    "the defaults bring %s's definition as it is",
    (name, definition) => {
      const { beadTypes } = resolvePlugins([defaults()]);
      expect(beadTypes.find((type) => type.name === name)).toBe(definition);
    },
  );

  test("they make the same beads as the plain bead types", () => {
    expect(
      bead(fractionBead, {}, { numerator: chars("1"), denominator: [] }),
    ).toEqual(
      bead(api.fraction, {}, { numerator: chars("1"), denominator: [] }),
    );
  });
});

// `defaultParselets` from strands is how a server, which has no input,
// parses with the built-ins. It must parse as `defaults()` does.
describe("defaultParselets", () => {
  const parselets = resolvePlugins([defaults()]).parselets ?? [];

  test("are the parselets the defaults() plugins bring", () => {
    const shared = defaultParselets.filter(
      (parselet) => parselet !== unsupportedBeadParselet,
    );
    expect(parselets.map(unmarked)).toEqual(
      expect.arrayContaining(shared.map(unmarked)),
    );
    // Where defaultParselets has one unsupported-bead parselet for sums,
    // integrals, limits and piecewise functions, each of those plugins brings
    // its own.
    expect(parselets).toHaveLength(defaultParselets.length + 3);
  });

  const over = (numerator: string, denominator: string) =>
    bead(
      fractionBead,
      {},
      { numerator: chars(numerator), denominator: chars(denominator) },
    );
  const squared = bead(subsupBead, {}, { sup: chars("2") });

  test.each<[string, Strand]>([
    ...[
      "2x+1",
      "x=±3",
      "-3!",
      "1.5x−.5",
      "1..2",
      "|x|y|",
      "(1,2]",
      "{1,2}",
      "{}",
      "(1",
      "1)",
      ")1",
      "×3",
      "2+",
      "sinx+cosx",
      "π∞e",
      "a≤b<c",
      "2÷3·4×5*6",
      "x,y",
    ].map((text): [string, Strand] => [text, chars(text)]),
    ["3½", [...chars("3"), over("1", "2")]],
    ["x²", [...chars("x"), squared]],
    ["−x²", [...chars("−x"), squared]],
    ...examples.map(({ name, root }): [string, Strand] => [name, root]),
  ])("parse %s as defaults() does", (_, contents) => {
    const expected = parseStructs(contents, parselets, {});
    const actual = parseStructs(contents, defaultParselets, {});
    expect(actual.result).toEqual(expected.result);
    expect(actual.issues).toEqual(expected.issues);
    expect(actual.fragments).toEqual(expected.fragments);
  });
});

describe("a server", () => {
  const beadTypes = definitions.map(([, definition]) => definition);

  test("checks and parses saved contents with the bead definitions and parselets", () => {
    const saved = JSON.stringify([
      bead(
        fractionBead,
        {},
        { numerator: chars("1"), denominator: chars("2") },
      ),
    ]);
    const contents = JSON.parse(saved) as Strand;
    expect(() => checkKnownBeadTypes(contents, beadTypes)).not.toThrow();
    expect(parseStructs(contents, defaultParselets, {}).result).toEqual(
      fractionStruct(1, 2),
    );
  });

  test("rejects saved contents with a bead type the definitions don't have", () => {
    const contents = [{ type: "acme/star", properties: {}, slots: {} }];
    expect(() => checkKnownBeadTypes(contents, beadTypes)).toThrow(
      /acme\/star/,
    );
  });
});

describe("names", () => {
  test("every slot of every built-in has a short name", () => {
    for (const { read: reading } of resolvePlugins([defaults()]).beadTypes) {
      for (const names of Object.values(reading.slots ?? {}) as SlotNames[]) {
        expect(names.short).toBeTypeOf("string");
      }
    }
  });
});
