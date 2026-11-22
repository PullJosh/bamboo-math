import {
  add,
  call,
  constants,
  divide,
  eq,
  multiply,
  power,
  subtract,
  symbol,
  toDebugString,
  type Condition,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  cancel,
  cancelWhere,
  conditionOf,
  solveFor,
  solveForWhere,
  solveSet,
  solveSetWhere,
} from "./index.js";

const x = symbol("x");
const y = symbol("y");
const a = symbol("a");
const show = (conditions: readonly Condition[]) =>
  conditions.map((c) => toDebugString(c));

describe("cancelWhere", () => {
  test.each<[string, Node, string, string[]]>([
    ["x²/x", divide(power(x, 2), x), "x", ["x ≠ 0"]],
    [
      "a difference of squares",
      divide(subtract(power(x, 2), 1), subtract(x, 1)),
      "x + 1",
      ["x ≠ 1"],
    ],
    [
      "a factor linear in x, solved for x",
      divide(multiply(x, add(x, 1)), add(x, 1)),
      "x",
      ["x ≠ -1"],
    ],
    [
      "a factor still left in the denominator",
      divide(x, power(x, 2)),
      "1 / x",
      [],
    ],
    [
      "a factor in two variables, as written",
      divide(multiply(x, add(x, y)), add(x, y)),
      "x",
      ["x + y ≠ 0"],
    ],
    ["numbers only", divide(6, 4), "3/2", []],
  ])("%s", (_, node, expected, where) => {
    const result = cancelWhere(node);
    expect(toDebugString(result.node)).toBe(expected);
    expect(show(result.where)).toEqual(where);
    expect(cancel(node)).toEqual(result.node);
  });
});

describe("solveForWhere", () => {
  test.each<[string, Node, string, string, string[]]>([
    ["xy = 1", eq(multiply(x, y), 1), "y", "y = 1 / x", ["x ≠ 0"]],
    [
      "a coefficient that's a sum",
      eq(add(multiply(x, y), y), 1),
      "y",
      "y = 1 / (x + 1)",
      ["x ≠ -1"],
    ],
    ["y² = x", eq(power(y, 2), x), "y", "y = ±root(x, 2)", ["x ≥ 0"]],
    [
      "a circle",
      eq(add(power(x, 2), power(y, 2)), 16),
      "y",
      "y = ±root(-x^2 + 16, 2)",
      ["-x^2 + 16 ≥ 0"],
    ],
    ["a number coefficient", eq(multiply(2, y), x), "y", "y = 1/2 · x", []],
    ["already solved", eq(y, divide(1, x)), "y", "y = 1 / x", []],
  ])("%s", (_, equation, variable, solved, where) => {
    const result = solveForWhere(equation, variable);
    expect(toDebugString(result.solved!)).toBe(solved);
    expect(show(result.where)).toEqual(where);
  });

  test("solveFor gives the same, without conditions", () => {
    const equation = eq(multiply(x, y), 1);
    const { where: _, ...plain } = solveForWhere(equation, "y");
    expect(solveFor(equation, "y")).toEqual(plain);
  });
});

describe("solveSetWhere", () => {
  test("a solution outside the domain is left out", () => {
    expect(
      toDebugString(solveSet(eq(divide(power(x, 2), x), 0), "x").set!),
    ).toBe("{}");
    expect(
      toDebugString(
        solveSet(eq(divide(subtract(power(x, 2), 1), subtract(x, 1)), 0), "x")
          .set!,
      ),
    ).toBe("{-1}");
  });

  test("a set-builder holds what its integer needs", () => {
    const { set } = solveSet(eq(call(constants.sin, power(x, 2)), 0), "x");
    expect(toDebugString(set!)).toBe(
      "{root(kπ, 2) | k ∈ ℤ, k ≥ 0} ∪ {-root(kπ, 2) | k ∈ ℤ, k ≥ 0}",
    );
  });

  test("conditions on other symbols", () => {
    const result = solveSetWhere(eq(multiply(a, x), 1), "x");
    expect(toDebugString(result.set!)).toBe("{1 / a}");
    expect(show(result.where)).toEqual(["a ≠ 0"]);
  });
});

describe("conditionOf", () => {
  test("a result as one condition", () => {
    const cancelled = cancelWhere(divide(power(x, 2), x));
    expect(toDebugString(conditionOf("y", cancelled))).toBe("y = x ∧ x ≠ 0");
    expect(toDebugString(conditionOf("y", { node: x, where: [] }))).toBe(
      "y = x",
    );
  });
});
