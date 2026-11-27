import { describe, expect, test } from "vitest";
import {
  add,
  apply,
  fraction as fractionOf,
  grouped,
  integer,
  multiply,
  power,
  symbol,
  type Node,
} from "@math-libraries/structs";
import { definePostfixParselet } from "@math-libraries/parse";
import {
  bead,
  fraction,
  isChar,
  parseStructs,
  productBindingPower,
  scriptBindingPower,
  subsup,
  type PathStep,
  type Position,
  type Strand,
  type StructsParselet,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Script beads (#156), through `parseStructs`. Expected structs are written by
// hand from #150's mappings.

/** A path step into slot `slot` of the bead at `index`. */
const into = (index: number, slot: string) => ({ bead: index, slot });

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

// Beads with slots, and decimals (#156), through `parseStructs`. Expected
// structs are written by hand from #150's mappings.

const parsed = (strand: Strand) =>
  parseStructs(strand, defaultGrammarParselets, {});

/** A fraction bead with the text of its numerator and denominator. */
const over = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

const x = symbol("x");

/** A script bead with the text of its subscript and superscript, if any. */
const script = (scripts: { sub?: string; sup?: string }) =>
  bead(
    subsup,
    {},
    {
      ...(scripts.sub !== undefined && { sub: chars(scripts.sub) }),
      ...(scripts.sup !== undefined && { sup: chars(scripts.sup) }),
    },
  );

describe("scripts", () => {
  const n = symbol("n");

  test.each<[string, Strand, Node]>([
    ["x₁", [...chars("x"), script({ sub: "1" })], symbol("x", integer(1))],
    [
      "x with subscript n+1",
      [...chars("x"), script({ sub: "n+1" })],
      symbol("x", add(n, integer(1))),
    ],
    ["x²", [...chars("x"), script({ sup: "2" })], power(x, integer(2))],
    [
      "x₁²",
      [...chars("x"), script({ sub: "1", sup: "2" })],
      power(symbol("x", integer(1)), integer(2)),
    ],
    [
      "2²",
      [...chars("2"), script({ sup: "2" })],
      power(integer(2), integer(2)),
    ],
    [
      "½²",
      [over("1", "2"), script({ sup: "2" })],
      power(fractionOf(1, 2), integer(2)),
    ],
    [
      "x to the n+1",
      [...chars("x"), script({ sup: "n+1" })],
      power(x, add(n, integer(1))),
    ],
    [
      "2×x²",
      [...chars("2×x"), script({ sup: "2" })],
      multiply.times(integer(2), power(x, integer(2))),
    ],
    [
      "1+x²",
      [...chars("1+x"), script({ sup: "2" })],
      add(integer(1), power(x, integer(2))),
    ],
    [
      "(x+1)²",
      [...chars("(x+1)"), script({ sup: "2" })],
      power(grouped(add(x, integer(1))), integer(2)),
    ],
  ])("%s", (_, strand, expected) => {
    expect(parsed(strand).result).toEqual(expected);
  });

  test.each<[string, Strand]>([
    ["a subscript after a number", [...chars("2"), script({ sub: "1" })]],
    [
      "a subscript after a subscript",
      [...chars("x"), script({ sub: "1" }), script({ sub: "2" })],
    ],
    [
      "a subscript after a power",
      [...chars("x"), script({ sup: "2" }), script({ sub: "1" })],
    ],
    ["a script bead with no scripts", [...chars("x"), script({})]],
    ["a script with nothing before it", [script({ sup: "2" })]],
    [
      "a superscript that doesn't parse",
      [...chars("x"), script({ sup: "2+" })],
    ],
  ])("%s doesn't parse", (_, strand) => {
    expect(parsed(strand).result).toBeUndefined();
  });

  test("a subscript after anything but a symbol is unsupported", () => {
    expect(parsed([...chars("2"), script({ sub: "1" })]).issues).toEqual([
      { kind: "unsupported", range: range([], 1, 2), beadType: "subsup" },
    ]);
  });

  test("a parselet of your own binds between products and scripts", () => {
    const factorial: StructsParselet = definePostfixParselet({
      bindingPower: (productBindingPower + scriptBindingPower) / 2,
      parse: (reader, left) =>
        reader.consume(isChar("!")) ? apply("factorial", [left]) : undefined,
    });
    const strand = [...chars("2×x"), script({ sup: "2" }), ...chars("!")];
    expect(
      parseStructs(strand, [...defaultGrammarParselets, factorial], {}).result,
    ).toEqual(
      multiply.times(integer(2), apply("factorial", [power(x, integer(2))])),
    );
  });

  describe("source ranges", () => {
    const strand = [...chars("1+x"), script({ sub: "1", sup: "2" })];

    test.each<[(string | number)[], ReturnType<typeof range>]>([
      [["args", 1], range([], 2, 4)],
      [["args", 1, "args", 0], range([], 2, 4)],
      [["args", 1, "args", 0, "subscript"], range([into(3, "sub")], 0, 1)],
      [["args", 1, "args", 1], range([into(3, "sup")], 0, 1)],
    ])("the node at %j is from %j", (path, expected) => {
      expect(parsed(strand).rangeAt(path)).toEqual(expected);
    });

    test.each<[Position, (string | number)[]]>([
      [{ path: [], gap: 3 }, ["args", 1, "args", 0]],
      [{ path: [into(3, "sub")], gap: 1 }, ["args", 1, "args", 0, "subscript"]],
      [{ path: [into(3, "sup")], gap: 0 }, ["args", 1, "args", 1]],
    ])("the smallest node around %j is the one at %j", (position, path) => {
      expect(parsed(strand).nodeAround(position)?.path).toEqual(path);
    });

    test("x in x² has its own range", () => {
      const { rangeAt } = parsed([...chars("x"), script({ sup: "2" })]);
      expect(rangeAt([])).toEqual(range([], 0, 2));
      expect(rangeAt(["args", 0])).toEqual(range([], 0, 1));
    });
  });
});
