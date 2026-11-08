import {
  add,
  call,
  constants,
  eq,
  lt,
  multiply,
  negate,
  power,
  subtract,
  toDebugString,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { describeStepText, solveFor, type SolveProblem } from "./index.js";
import { expectValidTrace } from "./testing.js";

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
      "y = 1/2x + 1/2",
      ["1/2x + 1/2"],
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
    ["one repeated solution", eq(squared(add("y", "x")), 0), "y = -x", ["-x"]],
  ])("%s", (_name, equation, result, solutions) => {
    const solved = solveFor(equation, "y");
    expectValidTrace(solved, equation);
    expect(solved.problem).toBeUndefined();
    expect(toDebugString(solved.result)).toBe(result);
    expect(solved.solutions.map((s) => toDebugString(s))).toEqual(solutions);
  });

  test.each<[string, Node, SolveProblem]>([
    ["not an equation", lt("x", "y"), { kind: "notEquation" }],
    ["no y", eq("x", 2), { kind: "noVariable" }],
    ["y cancels", eq(add("x", "y"), "y"), { kind: "noVariable" }],
    ["a cubic", eq(power("y", 3), "x"), { kind: "degree", degree: 3 }],
    [
      "y inside a function",
      eq(call(constants.sin, "y"), "x"),
      { kind: "inside", node: call(constants.sin, "y") },
    ],
  ])("%s can't be solved", (_name, equation, problem) => {
    const solved = solveFor(equation, "y");
    expect(solved.problem).toEqual(problem);
    expect(solved.solutions).toEqual([]);
    expect(solved.result).toBe(equation);
  });

  test("solves for x", () => {
    const equation = eq(add(times(3, "x"), times(2, "y")), 6);
    const solved = solveFor(equation, "x");
    expectValidTrace(solved, equation);
    expect(toDebugString(solved.result)).toBe("x = -2/3y + 2");
  });

  test("describes its steps", () => {
    const equation = eq(add(times("x", "y"), "y"), 1);
    const steps = solveFor(equation, "y").steps.map((s) => describeStepText(s));
    expect(steps).toEqual([
      "Subtract 1 from both sides",
      "Collect by y: xy + y = (x + 1)y",
      "Add 1 to both sides, then divide both sides by x + 1",
    ]);
  });
});
