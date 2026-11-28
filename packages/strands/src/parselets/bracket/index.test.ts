import { describe, expect, test } from "vitest";
import {
  add,
  grouped,
  integer,
  interval,
  multiply,
  negate,
  subtract,
  symbol,
  tuple,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { parseStructs, type PathStep } from "../../index.js";
import { defaultBracketParselet, defineBracketParselet } from "./index.js";
import { chars } from "../../chars.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Brackets and what's between them (#158), through `parseStructs`. Expected
// structs are written by hand from #150's mappings.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

const x = symbol("x");

const a = symbol("a");

const b = symbol("b");

describe("brackets", () => {
  test.each<[string, Node]>([
    ["(x+1)", grouped(add(x, integer(1)))],
    ["(x)", grouped(x)],
    ["[x]", grouped(x, "square")],
    ["(2)+1", add(grouped(integer(2)), integer(1))],
    ["2+(x+1)+3", add(integer(2), grouped(add(x, integer(1))), integer(3))],
    ["((x))", grouped(grouped(x))],
    ["[(x+1)]", grouped(grouped(add(x, integer(1))), "square")],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each<[string, Node]>([
    ["2(x+1)", multiply.implicit(integer(2), grouped(add(x, integer(1))))],
    ["(a)(b)", multiply.implicit(grouped(a), grouped(b))],
    [
      "(x+1)(x−1)",
      multiply.implicit(
        grouped(add(x, integer(1))),
        grouped(subtract(x, integer(1))),
      ),
    ],
    ["(2)3", multiply.implicit(grouped(integer(2)), integer(3))],
    ["x(1,2)", multiply.implicit(x, tuple(integer(1), integer(2)))],
    ["-(x)", negate(grouped(x))],
    ["(-2)", grouped(integer(-2))],
  ])("side by side: %s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test("(x) is from its brackets and x from what's between them", () => {
    // The x inside isn't in the struct, so it shows through a sum beside it.
    const { rangeAt } = parsed("(x)+x");
    expect(rangeAt(["args", 0])).toEqual({
      ...range([], 0, 3),
      inner: range([], 1, 2),
    });
    expect(rangeAt(["args", 1])).toEqual(range([], 4, 5));
  });
});

describe("the range inside brackets", () => {
  test("is inside the innermost brackets of ((x))", () => {
    expect(parsed("((x))").rangeAt([])).toEqual({
      ...range([], 0, 5),
      inner: range([], 2, 3),
    });
  });
});

describe("brackets around commas", () => {
  test.each<[string, Node]>([
    ["(1,2)", tuple(integer(1), integer(2))],
    ["(a,b,x)", tuple(a, b, x)],
    ["((1,2))", grouped(tuple(integer(1), integer(2)))],
    ["[a,b]", interval("[", a, b, "]")],
    ["(a,b]", interval("(", a, b, "]")],
    ["[a,b)", interval("[", a, b, ")")],
    [
      "[1,2,3]",
      withStyle(tuple(integer(1), integer(2), integer(3)), {
        brackets: "square",
      }),
    ],
    ["[a,b]+1", add(interval("[", a, b, "]"), integer(1))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test("() is empty", () => {
    expect(parsed("()").issues).toEqual([
      { kind: "empty", range: range([], 0, 2) },
    ]);
  });

  test("an interval is from its brackets", () => {
    expect(parsed("[a,b]").rangeAt([])).toEqual(range([], 0, 5));
    expect(parsed("[a,b]").rangeAt(["upper"])).toEqual(range([], 3, 4));
  });

  test("an option makes (a, b) an open interval", () => {
    const openPairs = defineBracketParselet({ roundPair: "interval" });
    const parselets = defaultGrammarParselets.map((parselet) =>
      parselet === defaultBracketParselet ? openPairs : parselet,
    );
    const parse = (text: string) =>
      parseStructs(chars(text), parselets, {}).result;
    expect(parse("(a,b)")).toEqual(interval("(", a, b, ")"));
    expect(parse("(a,b,x)")).toEqual(tuple(a, b, x));
    expect(parse("[a,b)")).toEqual(interval("[", a, b, ")"));
  });
});

describe("unmatched brackets", () => {
  test.each([
    ["(1", [0, 2]],
    ["(", [0, 1]],
    ["(1]", [2, 3]],
    ["[1)", [2, 3]],
    ["{1,2)", [4, 5]],
    ["[1,2}", [4, 5]],
    ["2×(x+1", [2, 6]],
    ["(]", [0, 2]],
    ["{)", [0, 2]],
  ])("%s", (text, [start, end]) => {
    const { result, issues } = parsed(text);
    expect(result).toBeUndefined();
    expect(issues).toEqual([
      { kind: "unmatchedBracket", range: range([], start!, end!) },
    ]);
  });

  test("what's after an unmatched bracket is a fragment", () => {
    expect(parsed("(x+1").fragments).toEqual([
      { result: add(x, integer(1)), range: range([], 1, 4) },
    ]);
  });

  test("an issue inside the brackets hides the unmatched bracket", () => {
    expect(parsed("(1+").issues).toEqual([
      { kind: "missingOperand", range: range([], 2, 3) },
    ]);
  });
});
