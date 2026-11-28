import { describe, expect, test } from "vitest";
import {
  add,
  apply,
  divide,
  equals,
  identical,
  integer,
  multiply,
  negate,
  plusMinus,
  subtract,
  symbol,
  validate,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { parseStructs } from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";
import {
  chain,
  eq,
  ge,
  grouped,
  gt,
  le,
  lt,
  ne,
  tuple,
} from "@math-libraries/structs";

// Infix operators, commas and relations (#155, #158), through `parseStructs`.
// Expected structs are written by hand from #150's mappings.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

const x = symbol("x");
const a = symbol("a");

const b = symbol("b");

const c = symbol("c");

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

describe("operators", () => {
  test.each<[string, Node]>([
    ["2+3×4", add(integer(2), multiply.times(integer(3), integer(4)))],
    ["2×3+4", add(multiply.times(integer(2), integer(3)), integer(4))],
    ["a−b−c", subtract(subtract(a, b), c)],
    ["a-b-c", subtract(subtract(a, b), c)],
    ["8÷4÷2", divide.obelus(divide.obelus(integer(8), integer(4)), integer(2))],
    ["a+b−c", subtract(add(a, b), c)],
    ["a−b+c", add(subtract(a, b), c)],
    ["2*3", multiply.times(integer(2), integer(3))],
    ["2·3", multiply.dot(integer(2), integer(3))],
    ["2⋅3", multiply.dot(integer(2), integer(3))],
    [
      "2÷3×4",
      multiply.times(divide.obelus(integer(2), integer(3)), integer(4)),
    ],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  // Structs ADR 0001: subtraction is a sum with a negated term.
  test.each<[string, Node]>([
    ["a+b−c", add(a, b, negate(c))],
    ["a−b+c", add(a, negate(b), c)],
    ["a−b−c", add(a, negate(b), negate(c))],
    ["a−2", add(a, integer(-2))],
    ["3−−2", add(integer(3), apply("negate", [integer(-2)]))],
    ["a+−b", add(a, withStyle(negate(b), { afterPlus: true }))],
    ["(a+b)−c", add(grouped(add(a, b)), negate(c))],
    ["a−(b+c)", add(a, negate(grouped(add(b, c))))],
  ])("a sum with subtraction is one sum: %s", (text, expected) => {
    const { result } = parsed(text);
    expect(result).toEqual(expected);
    expect(validate(result!)).toEqual([]);
  });

  // Structs ADR 0001: ± is unary only, so a ± b is a sum with a ±b term.
  test.each<[string, Node]>([
    ["a±b", add(a, plusMinus(b))],
    ["a±b±c", add(a, plusMinus(b), plusMinus(c))],
    ["a+b±c", add(a, b, plusMinus(c))],
    ["a±b−c", add(a, plusMinus(b), negate(c))],
    ["a±2b", add(a, plusMinus(multiply.implicit(integer(2), b)))],
    ["(a±b)±c", add(grouped(add(a, plusMinus(b))), plusMinus(c))],
  ])("a sum with ± is one sum: %s", (text, expected) => {
    const { result } = parsed(text);
    expect(result).toEqual(expected);
    expect(validate(result!)).toEqual([]);
  });

  test("a + −b differs from a − b only in style", () => {
    const afterPlus = parsed("a+−b").result!;
    const minus = parsed("a−b").result!;
    expect(equals(afterPlus, minus)).toBe(true);
    expect(identical(afterPlus, minus)).toBe(false);
  });

  test.each<[string, Node]>([
    ["a+b+c", add(a, b, c)],
    ["2×3×4", multiply.times(integer(2), integer(3), integer(4))],
    ["2×3*4", multiply.times(integer(2), integer(3), integer(4))],
    ["2·3⋅4", multiply.dot(integer(2), integer(3), integer(4))],
    ["2×3·4", multiply.dot(multiply.times(integer(2), integer(3)), integer(4))],
  ])(
    "an associative operation written the same way is one: %s",
    (text, expected) => {
      expect(parsed(text).result).toEqual(expected);
    },
  );
});

describe("commas", () => {
  test.each<[string, Node]>([
    ["1,2", tuple.bare(integer(1), integer(2))],
    ["1,2,3", tuple.bare(integer(1), integer(2), integer(3))],
    ["a+1,b", tuple.bare(add(a, integer(1)), b)],
    ["(1,2),3", tuple.bare(tuple(integer(1), integer(2)), integer(3))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each([
    ["1,", 1, 2],
    [",1", 0, 1],
  ])("%s is missing an operand", (text, start, end) => {
    expect(parsed(text).issues).toEqual([
      { kind: "missingOperand", range: range(start, end) },
    ]);
  });
});

describe("relations", () => {
  test.each<[string, Node]>([
    ["x=2", eq(x, integer(2))],
    ["a≠b", ne(a, b)],
    ["a<b", lt(a, b)],
    ["a≤b", le(a, b)],
    ["a>b", gt(a, b)],
    ["a≥b", ge(a, b)],
    ["x+1=2", eq(add(x, integer(1)), integer(2))],
    ["1<x≤3", chain(integer(1), "lt", x, "le", integer(3))],
    ["a=b=c", chain(a, "eq", b, "eq", c)],
    ["1<x>0", chain(integer(1), "lt", x, "gt", integer(0))],
    ["(a=b)=c", eq(grouped(eq(a, b)), c)],
    ["x=1,2", tuple.bare(eq(x, integer(1)), integer(2))],
    ["(x=1)", grouped(eq(x, integer(1)))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each([
    ["x=", 1, 2],
    ["=x", 0, 1],
    ["a<b≤", 3, 4],
  ])("%s is missing an operand", (text, start, end) => {
    expect(parsed(text).issues).toEqual([
      { kind: "missingOperand", range: range(start, end) },
    ]);
  });
});

describe("an operator with nothing on its right", () => {
  test.each<[string, ReturnType<typeof range>, Node, ReturnType<typeof range>]>(
    [
      ["2+", range(1, 2), integer(2), range(0, 1)],
      ["2−", range(1, 2), integer(2), range(0, 1)],
      ["2×", range(1, 2), integer(2), range(0, 1)],
      ["2÷", range(1, 2), integer(2), range(0, 1)],
      ["2±", range(1, 2), integer(2), range(0, 1)],
    ],
  )(
    "in %s, the operator is missing its right operand",
    (text, issueRange, fragment, fragmentRange) => {
      const { result, issues, fragments } = parsed(text);
      expect(result).toBeUndefined();
      expect(issues).toEqual([{ kind: "missingOperand", range: issueRange }]);
      expect(fragments).toEqual([{ result: fragment, range: fragmentRange }]);
    },
  );
});

// Moved from the deleted missing-left-operand parselet's tests (#155): parse's
// core now reports these, from the operators' `operator` tests.
describe("an operator with nothing on its left", () => {
  test.each<[string, ReturnType<typeof range>, Node, ReturnType<typeof range>]>(
    [
      ["×3", range(0, 1), integer(3), range(1, 2)],
      ["*3", range(0, 1), integer(3), range(1, 2)],
      ["+3", range(0, 1), integer(3), range(1, 2)],
      ["·3", range(0, 1), integer(3), range(1, 2)],
      ["÷3", range(0, 1), integer(3), range(1, 2)],
    ],
  )(
    "in %s, the operator is missing its left operand",
    (text, issueRange, fragment, fragmentRange) => {
      const { result, issues, fragments } = parsed(text);
      expect(result).toBeUndefined();
      expect(issues).toEqual([{ kind: "missingOperand", range: issueRange }]);
      expect(fragments).toEqual([{ result: fragment, range: fragmentRange }]);
    },
  );
});
