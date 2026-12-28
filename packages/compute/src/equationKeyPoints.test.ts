import {
  abs,
  add,
  call,
  constants,
  divide,
  eq,
  multiply,
  power,
  subtract,
  toDebugString,
  type Relation,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import {
  compileEquationKeyPoints,
  type EquationKeyPoint,
} from "./equationKeyPoints.js";
import type { Scope } from "./scope.js";

/** A number rounded to 6 places, so float noise doesn't fail a test. */
const round = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

/** A key point as `(x, y) = (exact, exact) zeros turns`, for comparing. */
const shown = ({ at, exact, zeros, turns }: EquationKeyPoint) =>
  [
    `(${at.map(round).join(", ")})`,
    exact.some(Boolean) &&
      `= (${exact.map((n) => (n ? toDebugString(n) : "?")).join(", ")})`,
    ...zeros.map((name) => `${name}=0`),
    ...turns.map(({ variable, kind }) => `${kind} ${variable}`),
  ]
    .filter(Boolean)
    .join(" ");

const keyPoints = (
  equation: Relation,
  half = 5,
  step = 0.07,
  scope: Scope = {},
) =>
  compileEquationKeyPoints(equation, scope, ["x", "y"])(
    { x: [-half, half], y: [-half, half] },
    step,
  ).map(shown);

const [x3, y3] = [power("x", 3), power("y", 3)];
const xy = multiply("x", "y");
const sin = (node: typeof xy) => call(constants.sin, node);

describe("compileEquationKeyPoints", () => {
  test("a loop's crossing, highest and rightmost points", () => {
    // The highest is at (∛2, ∛4).
    expect(keyPoints(eq(add(x3, y3), multiply(3, xy)))).toEqual([
      "(0, 0) = (0, 0) y=0 x=0",
      "(1.259921, 1.587401) max y",
      "(1.587401, 1.259921) max x",
    ]);
  });

  test("where it crosses the axes is solved for exactly if it can be", () => {
    // On the x-axis x² = 2, and on the y-axis y³ + y = 2.
    const equation = eq(add(y3, "y", power("x", 2)), 2);
    expect(keyPoints(equation)).toEqual([
      "(-1.414214, 0) = (-root(2, 2), 0) y=0",
      "(0, 1) = (0, ?) x=0 max y",
      "(1.414214, 0) = (root(2, 2), 0) y=0",
    ]);
  });

  test("a crossing that can't be solved for is found between samples", () => {
    // x⁵ − x − 1 has one zero.
    const equation = eq(
      add(power("y", 5), "y", xy),
      subtract(subtract(power("x", 5), "x"), 1),
    );
    expect(keyPoints(equation, 2)).toContain("(1.167304, 0) = (?, 0) y=0");
  });

  test("corners turn", () => {
    expect(keyPoints(eq(add(abs("x"), abs("y")), 3))).toEqual([
      "(-3, 0) = (?, 0) y=0 min x",
      "(0, -3) = (0, ?) x=0 min y",
      "(0, 3) = (0, ?) x=0 max y",
      "(3, 0) = (?, 0) y=0 max x",
    ]);
  });

  test("turns at the samples are found once, wherever the loop starts", () => {
    const equation = eq(add(power("x", 4), power("y", 4)), 16);
    for (const step of [0.5, 0.1, 0.07]) {
      expect(keyPoints(equation, 5, step)).toHaveLength(4);
    }
  });

  test("tips narrower than the samples", () => {
    // Each is where xy is an odd multiple of π/2, and y is ±1 beside it.
    const points = compileEquationKeyPoints(eq("y", sin(xy)), {}, ["x", "y"])(
      { x: [-10, 10], y: [-2, 2] },
      0.1,
    );
    const tops = points.filter(({ turns }) =>
      turns.some(({ variable }) => variable === "y"),
    );
    const places = tops.map(({ at }) => at.map(round).join());
    expect(places.sort()).toEqual(
      [-1, 1]
        .flatMap((y) =>
          [-1.5, 0.5, 2.5].map((k) => `${round(k * Math.PI)},${y}`),
        )
        .sort(),
    );
  });

  test("a curve that never turns has only where it crosses", () => {
    const equation = eq(add(y3, "y"), add(x3, "x"));
    expect(keyPoints(equation)).toEqual(["(0, 0) = (0, 0) y=0 x=0"]);
  });

  test("a pole is neither", () => {
    expect(keyPoints(eq(call(constants.tan, xy), 1), 2)).toEqual([]);
  });

  test("none are among lines too close together to see", () => {
    const rings = add(power("x", 2), power("y", 2));
    const equation = eq(call(constants.sin, rings), call(constants.cos, xy));
    expect(keyPoints(equation, 300, 3)).toEqual([]);
  });

  test("one with no value on an axis has only its others", () => {
    const equation = eq(add(divide("y", "x"), divide("x", 3)), power("y", 3));
    expect(() => keyPoints(equation)).not.toThrow();
  });

  test("the scope's values are used, but not for the variables", () => {
    const equation = eq(add(power("x", 4), power("y", 4)), "a");
    expect(keyPoints(equation, 5, 0.1, { a: 16, x: 7 })).toHaveLength(4);
  });
});
