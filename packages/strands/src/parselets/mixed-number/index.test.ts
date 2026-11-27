import { describe, expect, test } from "vitest";
import {
  add,
  decimal,
  divide,
  fraction as fractionOf,
  mixed,
  integer,
  multiply,
  power,
  symbol,
  type Node,
} from "@math-libraries/structs";
import {
  bead,
  fraction,
  mixedNumberParselet,
  parseStructs,
  radical,
  subsup,
  type Strand,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Mixed numbers (#157), through `parseStructs`. Expected structs are written by
// hand from #150's mappings.

/**
 * The beads written by `text`, where `²` is a script bead with superscript 2,
 * `√2` a radical bead with radicand 2, and `[n/d]` a fraction bead with
 * numerator `n` and denominator `d`.
 */
function beads(text: string): Strand {
  return text.split(/(²|√2|\[[^\]]*\])/).flatMap((part) => {
    if (part === "²") return [bead(subsup, {}, { sup: chars("2") })];
    if (part === "√2") return [bead(radical, {}, { radicand: chars("2") })];
    const over = /^\[(.*)\/(.*)\]$/.exec(part);
    if (over) {
      const [, numerator = "", denominator = ""] = over;
      return [
        bead(
          fraction,
          {},
          { numerator: chars(numerator), denominator: chars(denominator) },
        ),
      ];
    }
    return chars(part);
  });
}

const parsed = (text: string) =>
  parseStructs(beads(text), defaultGrammarParselets, {});

const x = symbol("x");

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

describe("mixed numbers", () => {
  test.each<[string, Node]>([
    ["3[5/8]", mixed(3, 5, 8)],
    ["3[0/5]", mixed(3, 0, 5)],
    ["23[1/2]", mixed(23, 1, 2)],
    ["3[12/8]", mixed(3, 12, 8)],
    ["-3[5/8]", mixed(-3, 5, 8)],
    ["2×3[5/8]", multiply.times(integer(2), mixed(3, 5, 8))],
    ["x3[5/8]", multiply.implicit(x, mixed(3, 5, 8))],
    ["3[5/8]x", multiply.implicit(mixed(3, 5, 8), x)],
    ["1+3[5/8]", add(integer(1), mixed(3, 5, 8))],
  ])("%s is a mixed number", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each<[string, Node]>([
    [
      "3[4/0]",
      multiply.implicit(integer(3), divide.fraction(integer(4), integer(0))),
    ],
    ["3[x/2]", multiply.implicit(integer(3), divide.fraction(x, integer(2)))],
    ["3[-5/8]", multiply.implicit(integer(3), fractionOf(-5, 8))],
    ["1.5[1/2]", multiply.implicit(decimal("1.5"), fractionOf(1, 2))],
    [
      "3[1/2]²",
      multiply.implicit(integer(3), power(fractionOf(1, 2), integer(2))),
    ],
  ])("%s isn't a mixed number", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test("a mixed number's range covers its digits and its fraction", () => {
    const { rangeAt } = parsed("1+23[1/2]");
    expect(rangeAt(["args", 1])).toEqual(range(2, 5));
  });

  describe("without the mixed-number parselet", () => {
    const withoutMixed = defaultGrammarParselets.filter(
      (parselet) => parselet !== mixedNumberParselet,
    );
    test.each<[string, Node]>([
      ["3[5/8]", multiply.implicit(integer(3), fractionOf(5, 8))],
      ["3[0/5]", multiply.implicit(integer(3), fractionOf(0, 5))],
      ["-3[5/8]", multiply.implicit(integer(-3), fractionOf(5, 8))],
      [
        "2×3[5/8]",
        multiply.times(
          integer(2),
          multiply.implicit(integer(3), fractionOf(5, 8)),
        ),
      ],
    ])("%s is a product", (text, expected) => {
      expect(parseStructs(beads(text), withoutMixed, {}).result).toEqual(
        expected,
      );
    });
  });
});
