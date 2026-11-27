import { describe, expect, test } from "vitest";
import {
  add,
  divide,
  grouped,
  integer,
  multiply,
  power,
  symbol,
  type Node,
} from "@math-libraries/structs";
import {
  bead,
  fraction,
  parseStructs,
  radical,
  subsup,
  type Strand,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Implicit multiplication (#157), through `parseStructs`. Expected structs are
// written by hand from #150's mappings.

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

const y = symbol("y");

const z = symbol("z");

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

describe("implicit multiplication", () => {
  test.each<[string, Node]>([
    ["2x", multiply.implicit(integer(2), x)],
    ["xy", multiply.implicit(x, y)],
    ["x2", multiply.implicit(x, integer(2))],
    ["xyz", multiply.implicit(x, y, z)],
    ["2xy", multiply.implicit(integer(2), x, y)],
    ["2x²", multiply.implicit(integer(2), power(x, integer(2)))],
    ["x²y", multiply.implicit(power(x, integer(2)), y)],
    ["2x+1", add(multiply.implicit(integer(2), x), integer(1))],
    ["1+2x", add(integer(1), multiply.implicit(integer(2), x))],
    ["2x×3", multiply.times(multiply.implicit(integer(2), x), integer(3))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each<[string, Node]>([
    ["6÷2x", divide.obelus(integer(6), multiply.implicit(integer(2), x))],
    ["x÷yz", divide.obelus(x, multiply.implicit(y, z))],
    ["2×3x", multiply.times(integer(2), multiply.implicit(integer(3), x))],
    ["2·3x", multiply.dot(integer(2), multiply.implicit(integer(3), x))],
    [
      "2×3x×4",
      multiply.times(integer(2), multiply.implicit(integer(3), x), integer(4)),
    ],
    ["2x÷3", divide.obelus(multiply.implicit(integer(2), x), integer(3))],
    [
      "1÷2x+1",
      add(
        divide.obelus(integer(1), multiply.implicit(integer(2), x)),
        integer(1),
      ),
    ],
    [
      "6÷2(1+2)",
      divide.obelus(
        integer(6),
        multiply.implicit(integer(2), grouped(add(integer(1), integer(2)))),
      ),
    ],
  ])(
    "binds tighter than a written product or division: %s",
    (text, expected) => {
      expect(parsed(text).result).toEqual(expected);
    },
  );

  test("a product's factors have their own ranges", () => {
    const { rangeAt } = parsed("12xy");
    expect(rangeAt([])).toEqual(range(0, 4));
    expect(rangeAt(["args", 0])).toEqual(range(0, 2));
    expect(rangeAt(["args", 2])).toEqual(range(3, 4));
  });
});
