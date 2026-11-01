import { describe, expect, test } from "vitest";
import {
  add,
  decimal,
  divide,
  fraction as fractionOf,
  grouped,
  mixed,
  integer,
  negate,
  subtract,
  multiply,
  plusMinus,
  power,
  sqrt,
  symbol,
  eq,
  type Node,
} from "@math-libraries/structs";
import {
  bead,
  defaultParselets,
  fraction,
  mixedNumberParselet,
  parseStructs,
  radical,
  subsup,
  type Strand,
} from "./index.js";
import { chars } from "./fixtures/index.js";

// Side by side, and signs (#157): implicit multiplication, unary minus and
// mixed numbers, through `parseStructs`. Expected structs are written by hand
// from #150's mappings.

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
  parseStructs(beads(text), defaultParselets, {});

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

describe("unary minus", () => {
  test.each<[string, Node]>([
    ["-2", integer(-2)],
    ["−2", integer(-2)],
    ["-2.5", decimal("-2.5")],
    ["-.5", decimal("-.5")],
    ["-x", negate(x)],
    ["-2x", multiply.implicit(integer(-2), x)],
    ["-2x²", multiply.implicit(integer(-2), power(x, integer(2)))],
    ["-2²", negate(power(integer(2), integer(2)))],
    ["-x²", negate(power(x, integer(2)))],
    ["--2", negate(integer(-2))],
    ["-[1/2]", negate(fractionOf(1, 2))],
    ["3−−2", subtract(integer(3), integer(-2))],
    ["3--x", subtract(integer(3), negate(x))],
    ["2×-3", multiply.times(integer(2), integer(-3))],
    ["-x-y", subtract(negate(x), y)],
    ["x-2", subtract(x, integer(2))],
    ["2x-3", subtract(multiply.implicit(integer(2), x), integer(3))],
    [
      "1+2x-3",
      subtract(add(integer(1), multiply.implicit(integer(2), x)), integer(3)),
    ],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test("a negative number's range includes its sign", () => {
    const { rangeAt } = parsed("3−−2");
    expect(rangeAt(["args", 1])).toEqual(range(2, 4));
  });

  test.each([
    ["-", range(0, 1)],
    ["2×-", range(2, 3)],
  ])("in %s, the minus is missing an operand", (text, issueRange) => {
    const { result, issues } = parsed(text);
    expect(result).toBeUndefined();
    expect(issues).toEqual([{ kind: "missingOperand", range: issueRange }]);
  });
});

describe("unary plus-minus", () => {
  test.each<[string, Node]>([
    ["±3", plusMinus(integer(3))],
    ["x=±3", eq(x, plusMinus(integer(3)))],
    ["±√2", plusMinus(sqrt(integer(2)))],
    ["±2²", plusMinus(power(integer(2), integer(2)))],
    ["±x", plusMinus(x)],
    ["±2x", multiply.implicit(plusMinus(integer(2)), x)],
    ["2×±3", multiply.times(integer(2), plusMinus(integer(3)))],
    ["2±3", plusMinus(integer(2), integer(3))],
    ["1±±2", plusMinus(integer(1), plusMinus(integer(2)))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each([
    ["±", range(0, 1)],
    ["2±", range(1, 2)],
    ["2×±", range(2, 3)],
  ])("in %s, the ± is missing an operand", (text, issueRange) => {
    const { result, issues } = parsed(text);
    expect(result).toBeUndefined();
    expect(issues).toEqual([{ kind: "missingOperand", range: issueRange }]);
  });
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
    const withoutMixed = defaultParselets.filter(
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
