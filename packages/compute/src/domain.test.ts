import {
  add,
  call,
  constants,
  divide,
  lambda,
  negate,
  power,
  root,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { domain } from "./domain.js";
import type { Scope } from "./scope.js";

const x = symbol("x");
const a = symbol("a");

describe("domain", () => {
  test.each<[string, Node, Scope, string]>([
    ["a polynomial", add(power(x, 2), 1), {}, "ℝ"],
    ["a denominator", divide(1, x), {}, "(-∞, 0) ∪ (0, ∞)"],
    ["a square root of a quotient", sqrt(divide(3, x)), {}, "(0, ∞)"],
    ["a root beside a denominator", add(sqrt(x), divide(1, x)), {}, "(0, ∞)"],
    ["x²/x, as written", divide(power(x, 2), x), {}, "(-∞, 0) ∪ (0, ∞)"],
    [
      "a radicand that's negative between its roots",
      sqrt(subtract(power(x, 2), 4)),
      {},
      "(-∞, -2] ∪ [2, ∞)",
    ],
    [
      "a radicand that's 0 only at a point",
      sqrt(negate(power(x, 2))),
      {},
      "{0}",
    ],
    ["an odd root", root(x, 3), {}, "ℝ"],
    ["a logarithm", call(constants.ln, subtract(x, 1)), {}, "(1, ∞)"],
    ["arcsin", call(constants.arcsin, x), {}, "[-1, 1]"],
    [
      "a parameter with a number",
      divide(1, subtract(x, a)),
      { a: 2 },
      "(-∞, 2) ∪ (2, ∞)",
    ],
    [
      "a function from the scope",
      call("f", x),
      { f: lambda(["t"], divide(1, "t")) },
      "(-∞, 0) ∪ (0, ∞)",
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(toDebugString(domain(node, scope).set!)).toBe(expected);
  });

  test("in another variable", () => {
    expect(toDebugString(domain(sqrt("t"), {}, "t").set!)).toBe("[0, ∞)");
  });

  test("a parameter without a number is a problem", () => {
    expect(domain(divide(1, subtract(x, a))).problem).toEqual({
      kind: "otherSymbols",
    });
  });

  test("boundaries that go on forever are a problem", () => {
    expect(domain(call(constants.tan, x)).problem).toEqual({
      kind: "endless",
    });
  });

  test("is the set alone", () => {
    expect(Object.keys(domain(sqrt(divide(3, x))))).toEqual(["set"]);
  });
});
