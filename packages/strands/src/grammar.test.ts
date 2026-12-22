import { testSerializers } from "./fixtures/index.js";
import { describe, expect, expectTypeOf, test } from "vitest";
import {
  call,
  constants,
  fraction as fractionOf,
  integer,
  interval,
  mixed,
  multiply,
  symbol,
  tuple,
} from "@bamboo-math/structs";
import {
  bead,
  defaultGrammar,
  defineBeadType,
  defineGrammarPiece,
  defineGrammarPreset,
  fraction,
  fractionsGrammar,
  namesGrammar,
  numbersGrammar,
  parseStructs,
  sum,
  resolveGrammar,
  writeStrand,
  type GrammarPiece,
  type Strand,
} from "./index.js";
import { chars } from "./chars.js";

// Grammars: grammar pieces combined into the parselets beads are parsed
// with (ADR 0031 of the input package).

const parse = (pieces: readonly GrammarPiece[], strand: Strand) =>
  parseStructs(strand, resolveGrammar(pieces).parselets, {});

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

const star = defineBeadType({ serialize: testSerializers, name: "acme/star" });

describe("resolveGrammar", () => {
  test("parses with every piece of the default grammar", () => {
    expect(parse([defaultGrammar()], chars("sinx")).result).toEqual(
      call.bare(constants.sin, symbol("x")),
    );
  });

  test.each([
    ["a bead type no piece claims", [bead(star)]],
    ["a built-in bead type no piece claims", [bead(sum)]],
    ["a bead type whose piece is off", [bead(fraction)]],
  ])("%s is unsupported", (_case, strand) => {
    const pieces = [defaultGrammar({ fractions: false })];
    expect(parse(pieces, strand).issues).toEqual([
      { kind: "unsupported", range: range(0, 1), beadType: strand[0]!.type },
    ]);
  });

  test("a claimed bead type is parsed by its piece", () => {
    const fractionBead = bead(
      fraction,
      {},
      { numerator: chars("1"), denominator: chars("2") },
    );
    const pieces = [numbersGrammar(), fractionsGrammar()];
    expect(parse(pieces, [fractionBead]).result).toMatchObject({
      kind: "rational",
      numerator: "1",
      denominator: "2",
    });
  });

  test("a later piece's parselets win", () => {
    const stars = (value: number) =>
      defineGrammarPiece(`stars${value}`, () => ({
        beadTypes: ["acme/star"],
        parselets: [
          {
            kind: "leaf",
            parse: (reader) =>
              reader.consume((b) => b.type === "acme/star") && integer(value),
          },
        ],
      }));
    expect(parse([stars(1)(), stars(2)()], [bead(star)]).result).toEqual(
      integer(2),
    );
  });

  test("its names are every piece's symbols", () => {
    const grammar = resolveGrammar([
      namesGrammar({ symbols: ["cost"] }),
      defineGrammarPiece("more", () => ({ names: { symbols: ["speed"] } }))(),
    ]);
    expect(grammar.names).toEqual({ symbols: ["cost", "speed"] });
  });

  test("by default it names no symbols: function names are the context's", () => {
    expect(resolveGrammar([defaultGrammar()]).names).toEqual({ symbols: [] });
  });

  test("a preset's options configure its pieces", () => {
    const pieces = [defaultGrammar({ names: { symbols: ["cost"] } })];
    expect(parse(pieces, chars("cost")).result).toEqual(symbol("cost"));
  });

  test("brackets({ roundPair }) chooses what (a, b) is", () => {
    const pieces = [defaultGrammar({ brackets: { roundPair: "interval" } })];
    expect(parse(pieces, chars("(1,2)")).result).toEqual(
      interval("(", integer(1), integer(2), ")"),
    );
    expect(parse([defaultGrammar()], chars("(1,2)")).result).toEqual(
      tuple(integer(1), integer(2)),
    );
  });

  describe("numbers({ mixedNumbers: false })", () => {
    const over = (numerator: string, denominator: string) =>
      bead(
        fraction,
        {},
        { numerator: chars(numerator), denominator: chars(denominator) },
      );
    const pieces = [defaultGrammar({ numbers: { mixedNumbers: false } })];
    const { parselets, writers } = resolveGrammar(pieces);

    test("reads 3⅝ as a product, not a mixed number", () => {
      const typed = [...chars("3"), over("5", "8")];
      expect(parse(pieces, typed).result).toEqual(
        multiply.implicit(integer(3), fractionOf(5, 8)),
      );
      expect(parse([defaultGrammar()], typed).result).toEqual(mixed(3, 5, 8));
    });

    test.each([
      ["3⅝", mixed(3, 5, 8), [over("29", "8")], "29", "8"],
      ["−3 2/4", mixed(-3, 2, 4), [...chars("−"), over("14", "4")], "-7", "2"],
    ])(
      "writes %s as an improper fraction",
      (_, node, strand, numerator, denominator) => {
        const { result, issues } = writeStrand(node, writers, {});
        expect(issues).toEqual([]);
        expect(result).toEqual(strand);
        expect(parseStructs(result, parselets, {}).result).toMatchObject({
          kind: "rational",
          numerator,
          denominator,
        });
      },
    );
  });

  test("a piece left out of a preset can be swapped for your own", () => {
    const pieces = [
      defaultGrammar({ names: false }),
      namesGrammar({ symbols: ["cost"] }),
    ];
    expect(parse(pieces, chars("cost")).result).toEqual(symbol("cost"));
  });

  test("throws when two pieces share a name", () => {
    expect(() => resolveGrammar([defaultGrammar(), namesGrammar()])).toThrow(
      /Two grammar pieces are named "names"\..*`false`/,
    );
  });

  test("a preset's options are typed from its pieces' factories", () => {
    const preset = defineGrammarPreset("preset", [
      fractionsGrammar,
      namesGrammar,
    ]);
    preset({ fractions: false, names: { symbols: ["cost"] } });
    // @ts-expect-error: a misspelled piece name
    preset({ fractoins: false });
    expectTypeOf(preset.name).toEqualTypeOf<"preset">();
  });
});
