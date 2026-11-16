import { describe, expect, expectTypeOf, test } from "vitest";
import {
  call,
  constant,
  grouped,
  integer,
  interval,
  symbol,
  tuple,
} from "@math-libraries/structs";
import {
  bead,
  defaultGrammar,
  defineBeadType,
  defineGrammarPiece,
  defineGrammarPreset,
  fraction,
  fractionsGrammar,
  integral,
  knownFunctions,
  namesGrammar,
  numbersGrammar,
  parseStructs,
  rename,
  replace,
  resolveGrammar,
  type GrammarPiece,
  type Strand,
} from "./index.js";
import { chars } from "./fixtures/index.js";

// Grammars: grammar pieces combined into the parselets beads are parsed
// with (ADR 0031 of the input package).

const parse = (pieces: readonly GrammarPiece[], strand: Strand) =>
  parseStructs(strand, resolveGrammar(pieces).parselets, {});

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

const star = defineBeadType({ name: "acme/star" });

describe("resolveGrammar", () => {
  test("parses with every piece of the default grammar", () => {
    expect(parse([defaultGrammar()], chars("sinx")).result).toEqual(
      call.bare(constant("sin"), symbol("x")),
    );
  });

  test.each([
    ["a bead type no piece claims", [bead(star)]],
    ["a built-in bead type no piece claims", [bead(integral)]],
    ["a bead type whose piece is off", [bead(fraction)]],
  ])("%s is unsupported", (_case, strand) => {
    const pieces = [defaultGrammar({ fractions: false })];
    expect(parse(pieces, strand).issues).toEqual([
      { kind: "unsupported", range: range(0, 1) },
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

  test("its names are every piece's functions and symbols", () => {
    const grammar = resolveGrammar([
      namesGrammar({ functions: ["lcm"], symbols: ["cost"] }),
      defineGrammarPiece("more", () => ({ names: { symbols: ["speed"] } }))(),
    ]);
    expect(grammar.names).toEqual({
      functions: ["lcm"],
      symbols: ["cost", "speed"],
    });
  });

  test("the default names are the known functions", () => {
    expect(resolveGrammar([defaultGrammar()]).names).toEqual({
      functions: knownFunctions,
      symbols: [],
    });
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
      grouped(tuple(integer(1), integer(2))),
    );
  });

  test("replace puts a piece in another's place", () => {
    const pieces = [
      defaultGrammar(),
      replace(namesGrammar({ symbols: ["cost"] })),
    ];
    expect(parse(pieces, chars("cost")).result).toEqual(symbol("cost"));
  });

  test("throws when two pieces share a name", () => {
    expect(() => resolveGrammar([defaultGrammar(), namesGrammar()])).toThrow(
      /Two grammar pieces are named "names"\..*replace.*rename/,
    );
    expect(() =>
      resolveGrammar([defaultGrammar(), rename(namesGrammar(), "more")]),
    ).not.toThrow();
  });

  test("throws when a replacement has nothing to replace", () => {
    expect(() =>
      resolveGrammar([defaultGrammar(), replace(namesGrammar(), "nams")]),
    ).toThrow(
      /replace\(…\) found no earlier grammar piece named "nams".* Did you mean "names"\?/,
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
