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
  defaultGrammar,
  bead,
  checkKnownBeadTypes,
  createState,
  defaults,
  handleKeyPress,
  integral,
  limit,
  listShorthands,
  parseStructs,
  piecewise,
  resolveGrammar,
  resolvePlugins,
  sum,
  typing,
  type BeadType,
  type InputConfig,
  type SlotNames,
  type Strand,
} from "../index.js";
import {
  defaultNameReader,
  mixedNumberReader,
  negativeReader,
  numberReader,
} from "../plugins/screen-reader/run-readers.js";
import { chunkKeyHandlers } from "../plugins/editing/chunk.js";
import { clipboardKeyHandlers } from "../plugins/editing/clipboard.js";
import { deleteKeyHandlers } from "../plugins/editing/delete.js";
import { greekShorthands } from "../plugins/greek/index.js";
import { moveKeyHandlers } from "../plugins/editing/move.js";
import { reviewKeyHandlers } from "../plugins/screen-reader/key-handlers.js";
import { scriptKeyHandlers } from "../plugins/scripts/key-handlers.js";
import { selectAll } from "../plugins/editing/select-all.js";
import { slashFraction } from "../plugins/fractions/key-handlers.js";
import { slotArrayKeyHandlers } from "../plugins/editing/slot-arrays.js";
import { symbolShorthands } from "../plugins/symbols/index.js";
import { undoKeyHandlers } from "../plugins/editing/undo.js";
import { charBead } from "../plugins/typing/index.js";
import { fractionBead } from "../plugins/fractions/index.js";
import { integralBead } from "../plugins/integrals/index.js";
import { limitBead } from "../plugins/limits/index.js";
import { matrixBead } from "../plugins/matrices/index.js";
import { piecewiseBead } from "../plugins/piecewise-functions/index.js";
import { radicalBead } from "../plugins/radicals/index.js";
import { structureShorthands } from "./defaults.js";
import { subsupBead } from "../plugins/scripts/index.js";
import { sumBead } from "../plugins/sums/index.js";
import { systemBead } from "../plugins/systems/index.js";
import { chars } from "../fixtures/index.js";

// The `defaults` preset (ADR 0029): every built-in feature as a plugin, which
// `defaults()` puts together, and every built-in bead type's definition, made
// with the public `defineBead`, carrying its built-in drawing and reading. The
// plain bead types stay in `strands` for servers, which parse without drawing.

/** The parselets of `defaultGrammar()`, as an input parses with by default. */
const { parselets } = resolveGrammar([defaultGrammar()]);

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
    // What the contents mean comes from the grammar, never from plugins.
    expect(config.grammar).toBeUndefined();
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
  ])("defaultGrammar() parses %s as unsupported", (_, unsupported) => {
    expect(parseStructs([unsupported], parselets, {}).issues).toEqual([
      {
        kind: "unsupported",
        range: { start: { path: [], gap: 0 }, end: { path: [], gap: 1 } },
        beadType: unsupported.type,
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
    expect(parseStructs(state.root, parselets, {}).result).toEqual(parsed);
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

describe("a server", () => {
  const beadTypes = definitions.map(([, definition]) => definition);

  test("checks and parses saved contents with the bead definitions and grammar", () => {
    const saved = JSON.stringify([
      bead(
        fractionBead,
        {},
        { numerator: chars("1"), denominator: chars("2") },
      ),
    ]);
    const contents = JSON.parse(saved) as Strand;
    expect(() => checkKnownBeadTypes(contents, beadTypes)).not.toThrow();
    expect(parseStructs(contents, parselets, {}).result).toEqual(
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
