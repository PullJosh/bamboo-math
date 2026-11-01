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
import { defaultParselets, parseStructs } from "./index.js";
import { chars } from "./fixtures/index.js";

// Absolute value bars (#159), through `parseStructs`. Expected structs are
// written by hand from #150's rule: a `|` opens where an operand is expected
// or when no bar is open, and otherwise closes the innermost open bar.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultParselets, {});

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
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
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
    // The second bar closes the first, so the last two are unpaired, and
    // the innermost is reported.
    ["|2|x||", [5, 6]],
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
