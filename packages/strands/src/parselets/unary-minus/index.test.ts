import { describe, expect, test } from "vitest";
import {
  add,
  decimal,
  fraction as fractionOf,
  grouped,
  integer,
  negate,
  subtract,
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

// Unary minus (#157), through `parseStructs`. Expected structs are written by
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

const y = symbol("y");

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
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
    ["-(2)", grouped(integer(-2))],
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
    expect(rangeAt(["args", 1, "args", 0])).toEqual(range(2, 4));
  });

  test("a negated term's range starts at the minus before it", () => {
    const { rangeAt } = parsed("3−−2");
    expect(rangeAt(["args", 1])).toEqual(range(1, 4));
  });

  test("around a negative term is that term, with its minus", () => {
    const found = parsed("1−[1/2]").nodeAround({
      path: [{ bead: 2, slot: "numerator" }],
      gap: 0,
    });
    expect(found?.path).toEqual(["args", 1]);
    expect(found?.node).toEqual(negate(fractionOf(1, 2)));
    expect(found?.range).toEqual(range(1, 3));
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
