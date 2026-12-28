import {
  and,
  divide,
  gt,
  lt,
  multiply,
  power,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { compileDenseSolid, compileDenseSurface } from "./denseSpace.js";
import { compileSolid } from "./solid.js";

const xy = ["x", "y"] as const;
const xyz = ["x", "y", "z"] as const;
const range = [-5, 5] as const;
const box = { x: range, y: range, z: range };

const sampled = (node: Node) =>
  compileDenseSurface(node, {}, xy)!(box, 0.25, range);

/** A curve's points, three numbers each. */
const pointsOf = (points: Float64Array) =>
  Array.from({ length: points.length / 3 }, (_, i) => [
    ...points.subarray(3 * i, 3 * i + 3),
  ]) as [number, number, number][];

/** Whether `value` is a fraction over a power of 3, with this parity over it. */
function gives(value: number, numerator: "even" | "odd") {
  for (let q = 1; q < 3 ** 20; q *= 3) {
    const p = Math.round(value * q);
    if (Math.abs(p / q - value) > 1e-13 * Math.abs(value)) continue;
    return Math.abs(p % 2) === (numerator === "odd" ? 1 : 0);
  }
  return false;
}

describe("dense surfaces", () => {
  test("x^x/y has two branches, with the exponent at each vertex", () => {
    const branches = sampled(divide(power("x", "x"), "y"));
    expect(branches.map((b) => b.numerator)).toEqual(["even", "odd"]);
    for (const { numerator, surface, exponents } of branches) {
      const sign = numerator === "even" ? 1 : -1;
      const points = pointsOf(surface.positions);
      expect(points.length).toBeGreaterThan(100);
      expect(exponents).toHaveLength(points.length);
      for (const [i, [x, y, z]] of points.entries()) {
        expect(x).toBeLessThanOrEqual(0);
        expect(exponents[i]).toBe(x);
        if (Math.abs(z) < 4.9 && x < 0) {
          expect(z * y).toBeCloseTo(sign * Math.abs(x) ** x, 2);
        }
      }
    }
  });

  test("the exponent can depend on both variables", () => {
    const [even] = sampled(power(-1, multiply("x", "y")));
    for (const [i, [x, y, z]] of pointsOf(even!.surface.positions).entries()) {
      expect(even!.exponents[i]).toBeCloseTo(x * y, 9);
      expect(z).toBe(1);
    }
  });

  test("there's nothing where a surface isn't dense", () => {
    expect(compileDenseSurface(power(2, "x"), {}, xy)).toBeUndefined();
    const nested = power(-2, power(-2, "x"));
    expect(compileDenseSurface(nested, {}, xy)).toBeUndefined();
  });
});

describe("dense solids", () => {
  const sheets = (node: Node) => compileDenseSolid(node, {}, xyz)!(box, 0.5);

  test("y < x^x is half-planes, each at an x that has a value", () => {
    const found = sheets(lt("y", power("x", "x")));
    expect(new Set(found.map((s) => s.numerator)).size).toBe(2);
    expect(found.length).toBeGreaterThan(8);
    for (const { variable, exponent, numerator, surface } of found) {
      expect(variable).toBe("x");
      expect(exponent).toBeLessThan(0);
      expect(gives(exponent, numerator)).toBe(true);
      const top =
        (numerator === "even" ? 1 : -1) * Math.abs(exponent) ** exponent;
      const points = pointsOf(surface.positions);
      expect(points.every(([, , x]) => x === exponent)).toBe(true);
      // Down from the curve, and as far as the box goes.
      const ys = points.map(([y]) => y);
      expect(Math.max(...ys)).toBeCloseTo(Math.min(top, 5), 6);
      expect(Math.min(...ys)).toBe(-5);
    }
  });

  test("a chain is cut off at both ends", () => {
    const between = and(gt("z", 0), lt("z", power(-2, "x")));
    for (const { surface, numerator } of sheets(between)) {
      expect(numerator).toBe("even");
      for (const [, z] of pointsOf(surface.positions)) {
        expect(z).toBeGreaterThanOrEqual(0);
      }
    }
  });

  test("an exponent of two variables gives curved sheets", () => {
    const found = sheets(lt("z", power(-1, multiply("x", "y"))));
    expect(found.length).toBeGreaterThan(10);
    for (const { exponent, surface } of found) {
      for (const [y, , x] of pointsOf(surface.positions)) {
        // Where the box cuts it off, only about.
        if (Math.abs(x) < 4.9) expect(x * y).toBeCloseTo(exponent, 6);
      }
    }
  });

  test("it's no part of the ordinary solid", () => {
    const node = lt("y", power("x", "x"));
    const { positions, ends } = compileSolid(node, {}, xyz)(box, 0.5);
    expect(ends.length).toBeGreaterThan(0);
    const xs = pointsOf(positions).map(([x]) => x);
    expect(Math.min(...xs)).toBeCloseTo(0, 6);
    const everywhere = lt("z", power(-2, "x"));
    expect(compileSolid(everywhere, {}, xyz)(box, 0.5).ends).toHaveLength(0);
  });

  test("nothing is given when the exponent can't be solved", () => {
    const node = lt("z", power(-1, power(2, power("x", 3))));
    expect(compileDenseSolid(node, {}, xyz)).toBeUndefined();
  });
});
