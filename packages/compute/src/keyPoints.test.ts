import {
  abs,
  add,
  call,
  constants,
  divide,
  integer,
  lambda,
  multiply,
  power,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { compileKeyPoints, type KeyPoint } from "./keyPoints.js";
import type { Scope } from "./scope.js";

const x = symbol("x");
const a = symbol("a");
const f = symbol("f");

/** A number rounded to 6 places, so float noise doesn't fail a test. */
const round = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

/** A key point as `kinds (t, v) exact`, for comparing. */
const shown = ({ kinds, t, v, exactT, exactV }: KeyPoint) => {
  const exact = [exactT, exactV].map((n) => (n ? toDebugString(n) : "?"));
  return `${kinds.join("+")} (${round(t)}, ${round(v)}) = (${exact.join(", ")})`;
};

const keyPoints = (
  node: Node,
  from: number,
  to: number,
  scope: Scope = {},
  step = 0.01,
) => compileKeyPoints(node, scope, "x")({ x: [from, to] }, step).map(shown);

describe("compileKeyPoints", () => {
  test("a parabola's zeros, start and vertex, solved exactly", () => {
    expect(keyPoints(subtract(power(x, 2), 4), -5, 5)).toEqual([
      "zero (-2, 0) = (-2, 0)",
      "start+min (0, -4) = (0, -4)",
      "zero (2, 0) = (2, 0)",
    ]);
  });

  test("zeros it can't solve are found between samples", () => {
    const cubic = subtract(subtract(power(x, 3), x), 1);
    const points = compileKeyPoints(cubic, {}, "x")({ x: [-3, 3] }, 0.01);
    const zero = points.find((p) => p.kinds.includes("zero"))!;
    expect(zero.exactT).toBeUndefined();
    expect(zero.exactV).toEqual(integer(0));
    expect(zero.t).toBeCloseTo(1.324717957, 9);
    // Its turns solve exactly, from 3x² − 1 = 0.
    expect(
      points
        .filter((p) => p.exactT && !p.kinds.includes("start"))
        .map((p) => [p.kinds, round(p.t)]),
    ).toEqual([
      [["max"], round(-1 / Math.sqrt(3))],
      [["min"], round(1 / Math.sqrt(3))],
    ]);
  });

  test("turns it can't solve are found around samples", () => {
    // 4x³ − 9x² + 1 = 0 is a cubic.
    const quartic = add(subtract(power(x, 4), multiply(3, power(x, 3))), x);
    const points = compileKeyPoints(quartic, {}, "x")({ x: [-3, 4] }, 0.01);
    const turns = points.filter((p) => !p.kinds.includes("zero"));
    expect(turns.map((p) => p.kinds.join("+"))).toEqual(["min", "max", "min"]);
    const slope = (t: number) => 4 * t ** 3 - 9 * t ** 2 + 1;
    for (const { t } of turns) {
      expect(slope(t)).toBeCloseTo(0, 6);
    }
  });

  test("sin x's zeros and turns, from its families of solutions", () => {
    expect(keyPoints(call(constants.sin, x), -4, 4)).toEqual([
      "zero (-3.141593, 0) = (-π, 0)",
      "min (-1.570796, -1) = (-(π / 2), -1)",
      "start+zero (0, 0) = (0, 0)",
      "max (1.570796, 1) = (π / 2, 1)",
      "zero (3.141593, 0) = (π, 0)",
    ]);
  });

  test("a pole is no zero or turn", () => {
    expect(keyPoints(divide(1, x), -3, 3)).toEqual([]);
    // tan x changes sign at its poles, as it does at its zeros.
    const tan = call(constants.tan, x);
    expect(keyPoints(tan, -2, 2)).toEqual(["start+zero (0, 0) = (0, 0)"]);
  });

  test("a hole is no zero", () => {
    expect(keyPoints(divide(power(x, 2), x), -3, 3)).toEqual([]);
  });

  test("x³ doesn't turn where its derivative is 0", () => {
    expect(keyPoints(power(x, 3), -3, 3)).toEqual([
      "start+zero (0, 0) = (0, 0)",
    ]);
  });

  test("a corner turns", () => {
    expect(keyPoints(subtract(abs(x), 1), -3, 3)).toEqual([
      "zero (-1, 0) = (?, 0)",
      "start+min (0, -1) = (0, -1)",
      "zero (1, 0) = (?, 0)",
    ]);
  });

  test("a half circle's ends are zeros, and its top a turn", () => {
    expect(keyPoints(sqrt(subtract(16, power(x, 2))), -5, 5)).toEqual([
      "zero (-4, 0) = (-4, 0)",
      "start+max (0, 4) = (0, 4)",
      "zero (4, 0) = (4, 0)",
    ]);
  });

  test("definitions in scope are written out", () => {
    const scope = { a: 2, f: lambda([x], subtract(multiply(a, x), 1)) };
    expect(keyPoints(call(f, x), -3, 3, scope)).toEqual([
      "start (0, -1) = (0, -1)",
      "zero (0.5, 0) = (1/2, 0)",
    ]);
  });

  test("an irrational value is given exactly", () => {
    // 3x² − 1 = 0 at ±1/√3, where x³ − x − 1 is −1 ∓ 2/(3√3).
    const cubic = subtract(subtract(power(x, 3), x), 1);
    const turns = compileKeyPoints(
      cubic,
      {},
      "x",
    )({ x: [-3, 3] }, 0.01).filter((p) => !p.kinds.includes("zero"));
    expect(
      turns.map((p) => [
        p.kinds,
        toDebugString(p.exactT!),
        toDebugString(p.exactV!),
      ]),
    ).toEqual([
      [["max"], "-(root(3, 2) / 3)", "-1 + 2root(3, 2) / 9"],
      [["start"], "0", "-1"],
      [["min"], "root(3, 2) / 3", "-1 - 2root(3, 2) / 9"],
    ]);
  });

  test("only what's in range", () => {
    expect(keyPoints(subtract(power(x, 2), 4), 1, 5)).toEqual([
      "zero (2, 0) = (2, 0)",
    ]);
  });
});
