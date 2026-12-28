import {
  add,
  call,
  constants,
  eq,
  lt,
  multiply,
  negate,
  plusMinus,
  power,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  validate,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { solveFor, type SolveProblem } from "./index.js";
import { expectSolutions } from "./testing.js";

const times = multiply.implicit;
const squared = (n: Node | string) => power(n, 2);

describe("solveFor", () => {
  test.each<[string, Node, string, string[]]>([
    [
      "already solved",
      eq("y", add(times(2, "x"), 1)),
      "y = 2x + 1",
      ["2x + 1"],
    ],
    ["sides swapped", eq(add(times(2, "x"), 1), "y"), "y = 2x + 1", ["2x + 1"]],
    ["linear", eq(add("x", "y"), 3), "y = -x + 3", ["-x + 3"]],
    [
      "linear with a number coefficient",
      eq(times(2, "y"), add("x", 1)),
      "y = 1/2 · x + 1/2",
      ["1/2 · x + 1/2"],
    ],
    ["negative coefficient", eq(negate("y"), "x"), "y = -x", ["-x"]],
    [
      "coefficient with another variable",
      eq(add(times("x", "y"), "y"), 1),
      "y = 1 / (x + 1)",
      ["1 / (x + 1)"],
    ],
    [
      "negative coefficient with another variable",
      eq(negate(times("x", "y")), 1),
      "y = -1 / x",
      ["-1 / x"],
    ],
    [
      "a circle",
      eq(add(squared("x"), squared("y")), 4),
      "y = ±root(-x^2 + 4, 2)",
      ["root(-x^2 + 4, 2)", "-root(-x^2 + 4, 2)"],
    ],
    [
      "a sideways parabola",
      eq(squared("y"), "x"),
      "y = ±root(x, 2)",
      ["root(x, 2)", "-root(x, 2)"],
    ],
    [
      "a perfect square",
      eq(squared("y"), times(4, squared("x"))),
      "y = ±2x",
      ["2x", "-2x"],
    ],
    [
      "the quadratic formula",
      eq(add(squared("y"), "y"), "x"),
      "y = (-1 ± root(4x + 1, 2)) / 2",
      ["(-1 + root(4x + 1, 2)) / 2", "(-1 - root(4x + 1, 2)) / 2"],
    ],
    [
      "the quadratic formula with an exact root",
      eq(add(squared("y"), times(3, "y"), 2), 0),
      "y = (-3 ± 1) / 2",
      ["-1", "-2"],
    ],
    [
      "the quadratic formula with a variable root",
      eq(add(squared("y"), times(2, "y"), 1), squared("x")),
      "y = (-2 ± 2x) / 2",
      ["x - 1", "-x - 1"],
    ],
    [
      "a leading coefficient with another variable",
      eq(add(times("x", squared("y")), "y"), 1),
      "y = (-1 ± root(4x + 1, 2)) / (2x)",
      ["(-1 + root(4x + 1, 2)) / (2x)", "(-1 - root(4x + 1, 2)) / (2x)"],
    ],
    [
      "brackets to expand",
      eq(squared(subtract("y", 1)), "x"),
      "y = (2 ± root(4x, 2)) / 2",
      ["(2 + root(4x, 2)) / 2", "(2 - root(4x, 2)) / 2"],
    ],
    [
      "already solved with ±",
      eq("y", plusMinus(sqrt(subtract(16, squared("x"))))),
      "y = ±root(16 - x^2, 2)",
      ["root(16 - x^2, 2)", "-root(16 - x^2, 2)"],
    ],
    [
      "already solved with a ± term",
      eq("y", plusMinus(1, "x")),
      "y = 1 ± x",
      ["1 + x", "1 - x"],
    ],
    [
      "already solved with a ± number",
      eq("y", plusMinus("x", 2)),
      "y = x ± 2",
      ["x + 2", "x - 2"],
    ],
    [
      "already solved with a ± sum",
      eq("y", plusMinus(1, add("x", 2))),
      "y = 1 ± (x + 2)",
      ["1 + x + 2", "1 - (x + 2)"],
    ],
    ["a cube", eq(power("y", 3), "x"), "y = root(x, 3)", ["root(x, 3)"]],
    [
      "a sum of cubes",
      eq(add(power("x", 3), power("y", 3)), 1),
      "y = root(-x^3 + 1, 3)",
      ["root(-x^3 + 1, 3)"],
    ],
    [
      "a power of a product",
      eq(power(times("x", "y"), 3), 1),
      "y = 1 / x",
      ["1 / x"],
    ],
    [
      "an odd power of a product that's negative",
      eq(power(times("x", "y"), 3), -8),
      "y = -2 / x",
      ["-2 / x"],
    ],
    [
      "an even power of a product",
      eq(power(times("x", "y"), 4), 1),
      "y = ±1 / x",
      ["1 / x", "-(1 / x)"],
    ],
    [
      "a fourth power",
      eq(power("y", 4), "x"),
      "y = ±root(x, 4)",
      ["root(x, 4)", "-root(x, 4)"],
    ],
    ["a power that's 0", eq(power("y", 5), 0), "y = 0", ["0"]],
    [
      "a power of a sum",
      eq(power(add("x", "y"), 3), 1),
      "y = -x + 1",
      ["-x + 1"],
    ],
    [
      "a power of a sum with a root",
      eq(power(add(times(2, "y"), "x"), 3), "x"),
      "y = -1/2 · x + root(1/8 · x, 3)",
      ["-1/2 · x + root(1/8 · x, 3)"],
    ],
    [
      "an even power of a sum",
      eq(power(subtract("y", "x"), 4), "x"),
      "y = x ± root(x, 4)",
      ["x + root(x, 4)", "x - root(x, 4)"],
    ],
    ["one repeated solution", eq(squared(add("y", "x")), 0), "y = -x", ["-x"]],
  ])("%s", (_name, equation, solved, solutions) => {
    const solving = solveFor(equation, "y");
    expect(solving.problem).toBeUndefined();
    expect(solving.solved && toDebugString(solving.solved)).toBe(solved);
    expect(solving.solutions.map((s) => toDebugString(s))).toEqual(solutions);
    expectSolutions(equation, symbol("y"), solving.solutions);
  });

  test.each<[string, Node, SolveProblem]>([
    ["not an equation", lt("x", "y"), { kind: "notEquation" }],
    ["no y", eq("x", 2), { kind: "noVariable" }],
    ["y cancels", eq(add("x", "y"), "y"), { kind: "noVariable" }],
    [
      "a cubic with a lower power",
      eq(add(power("y", 3), "y"), "x"),
      { kind: "degree", degree: 3 },
    ],
    [
      "y inside a function",
      eq(call(constants.sin, "y"), "x"),
      { kind: "inside", node: call(constants.sin, "y") },
    ],
  ])("%s can't be solved", (_name, equation, problem) => {
    const solving = solveFor(equation, "y");
    expect(solving.problem).toEqual(problem);
    expect(solving.solutions).toEqual([]);
    expect(solving.solved).toBeUndefined();
  });

  test("splitting a ± gives values in their canonical shape", () => {
    const solving = solveFor(eq("y", plusMinus(1, add("x", 2))), "y");
    expect(solving.solutions).toEqual([
      add(1, "x", 2),
      add(1, negate(add("x", 2))),
    ]);
    for (const s of solving.solutions) expect(validate(s)).toEqual([]);
  });

  test("solves for x", () => {
    const equation = eq(add(times(3, "x"), times(2, "y")), 6);
    const solving = solveFor(equation, "x");
    expect(solving.solved && toDebugString(solving.solved)).toBe(
      "x = -2/3 · y + 2",
    );
    expectSolutions(equation, symbol("x"), solving.solutions);
  });
});
