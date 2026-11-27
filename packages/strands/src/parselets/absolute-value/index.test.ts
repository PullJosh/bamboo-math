import { describe, expect, test } from "vitest";
import {
  abs,
  add,
  grouped,
  integer,
  multiply,
  negate,
  subtract,
  symbol,
  type Node,
} from "@math-libraries/structs";
import { parseStructs } from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";
import { divide, sqrt } from "@math-libraries/structs";
import { bead, fraction, radical, type Strand } from "../../index.js";

// Absolute value bars (#159), through `parseStructs`. Expected structs are
// written by hand from #150's rule: a `|` opens where an operand is expected
// or when no bar is open, and otherwise closes the innermost open bar, unless
// closing it would leave the bars after it no way to pair and opening would
// not.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

const x = symbol("x");

const y = symbol("y");

const a = symbol("a");

const b = symbol("b");

const c = symbol("c");

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

describe("absolute value bars", () => {
  test.each<[string, Node]>([
    ["|x|", abs(x)],
    ["2|x|", multiply.implicit(integer(2), abs(x))],
    ["|a|b|c|", multiply.implicit(abs(a), b, abs(c))],
    ["||x|−|y||", abs(subtract(abs(x), abs(y)))],
    ["|−x|", abs(negate(x))],
    ["|x+1|", abs(add(x, integer(1)))],
    ["|x|+|y|", add(abs(x), abs(y))],
    ["|x|y", multiply.implicit(abs(x), y)],
    ["|2·|x||", abs(multiply.dot(integer(2), abs(x)))],
    ["|(x)|", abs(grouped(x))],
    ["(|x|)", grouped(abs(x))],
    ["||x|y|", abs(multiply.implicit(abs(x), y))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  // Closing the second bar would leave the last two with nothing between
  // them, which can't be a pair, so it opens instead.
  test.each<[string, Node]>([
    ["|2|x||", abs(multiply.implicit(integer(2), abs(x)))],
    ["|x|y||", abs(multiply.implicit(x, abs(y)))],
    [
      "|1|2|x|||",
      abs(
        multiply.implicit(
          integer(1),
          abs(multiply.implicit(integer(2), abs(x))),
        ),
      ),
    ],
    ["|2|x||+1", add(abs(multiply.implicit(integer(2), abs(x))), integer(1))],
  ])(
    "a bar closes only if the bars after it can still pair: %s",
    (text, expected) => {
      expect(parsed(text).result).toEqual(expected);
    },
  );

  // Both readings pair every bar, so the rule decides: the second bar closes.
  test("|3|x|−1| is |3|·x·|−1|", () => {
    expect(parsed("|3|x|−1|").result).toEqual(
      multiply.implicit(abs(integer(3)), x, abs(integer(-1))),
    );
  });

  test("|x| is from its bars and x from what's between them", () => {
    const { rangeAt } = parsed("1+|x|");
    expect(rangeAt(["args", 1])).toEqual(range(2, 5));
    expect(rangeAt(["args", 1, "args", 0])).toEqual(range(3, 4));
  });
});

describe("unpaired bars", () => {
  test.each([
    ["|x", [0, 2]],
    ["|", [0, 1]],
    ["x|", [1, 2]],
    ["|x|y|", [4, 5]],
    ["|x+1", [0, 4]],
    // Neither reading of the second bar pairs every bar, so it closes, as
    // it will once `y|` is typed after it.
    ["|2|x|", [4, 5]],
  ])("%s", (text, [start, end]) => {
    const { result, issues } = parsed(text);
    expect(result).toBeUndefined();
    expect(issues).toEqual([
      { kind: "unmatchedBracket", range: range(start!, end!) },
    ]);
  });

  test("what's after an unpaired bar is a fragment", () => {
    expect(parsed("|x+1").fragments).toEqual([
      { result: add(x, integer(1)), range: range(1, 4) },
    ]);
  });
});

// Bars pair within their own strand, so a bar open around a slot doesn't
// make a `|` inside it close.
describe("absolute value bars in slots", () => {
  const bar = chars("|");
  /** A fraction bead with the text of its numerator and denominator. */
  const over = (numerator: string, denominator: string) =>
    bead(
      fraction,
      {},
      { numerator: chars(numerator), denominator: chars(denominator) },
    );
  /** A radical bead with the text of its radicand. */
  const rad = (radicand: string) =>
    bead(radical, {}, { radicand: chars(radicand) });
  test.each<[string, Strand, Node]>([
    [
      "|2|x|/3|",
      [...bar, over("2|x|", "3"), ...bar],
      abs(divide.fraction(multiply.implicit(integer(2), abs(x)), integer(3))),
    ],
    [
      "||2|x||/3|",
      [...bar, over("|2|x||", "3"), ...bar],
      abs(
        divide.fraction(abs(multiply.implicit(integer(2), abs(x))), integer(3)),
      ),
    ],
    [
      "|√x|x||",
      [...bar, rad("x|x|"), ...bar],
      abs(sqrt(multiply.implicit(x, abs(x)))),
    ],
  ])("%s", (_, strand, expected) => {
    expect(parseStructs(strand, defaultGrammarParselets, {}).result).toEqual(
      expected,
    );
  });
});
