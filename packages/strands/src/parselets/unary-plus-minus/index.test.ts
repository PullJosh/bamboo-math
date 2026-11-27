import { describe, expect, test } from "vitest";
import {
  add,
  integer,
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
  fraction,
  parseStructs,
  radical,
  subsup,
  type Strand,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Unary plus-minus (#157), through `parseStructs`. Expected structs are written
// by hand from #150's mappings.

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

describe("unary plus-minus", () => {
  test.each<[string, Node]>([
    ["±3", plusMinus(integer(3))],
    ["x=±3", eq(x, plusMinus(integer(3)))],
    ["±√2", plusMinus(sqrt(integer(2)))],
    ["±2²", plusMinus(power(integer(2), integer(2)))],
    ["±x", plusMinus(x)],
    ["±2x", multiply.implicit(plusMinus(integer(2)), x)],
    ["2×±3", multiply.times(integer(2), plusMinus(integer(3)))],
    ["2±3", add(integer(2), plusMinus(integer(3)))],
    ["1±±2", add(integer(1), plusMinus(plusMinus(integer(2))))],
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
