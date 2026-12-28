import {
  abs,
  add,
  call,
  constants,
  divide,
  fraction,
  multiply,
  ne,
  negate,
  power,
  root,
  sqrt,
  subtract,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import {
  compileCurve,
  specialPoints,
  type CurvePoint,
  type SpecialPoint,
} from "./curve.js";
import type { Scope } from "./scope.js";

const x = symbol("x");
const a = symbol("a");

/** A number rounded to 6 places, so float noise doesn't fail a test. */
const round = (n: number | undefined) =>
  n === undefined || !Number.isFinite(n) ? n : Math.round(n * 1e6) / 1e6 + 0;

type Expected = Pick<SpecialPoint, "kind" | "at" | "value" | "left" | "right">;

const rounded = ({ kind, at, value, left, right }: SpecialPoint): Expected => ({
  kind,
  at: round(at)!,
  value: round(value),
  left: round(left),
  right: round(right),
});

describe("specialPoints", () => {
  test.each<[string, Node, Scope, Expected[]]>([
    ["none for a polynomial", power(x, 2), {}, []],
    [
      "a pole, −∞ to +∞",
      divide(1, x),
      {},
      [
        {
          kind: "pole",
          at: 0,
          value: undefined,
          left: -Infinity,
          right: Infinity,
        },
      ],
    ],
    [
      "a pole, +∞ on both sides",
      divide(1, power(x, 2)),
      {},
      [
        {
          kind: "pole",
          at: 0,
          value: undefined,
          left: Infinity,
          right: Infinity,
        },
      ],
    ],
    [
      "a pole at a parameter",
      divide(1, subtract(x, a)),
      { a: 3 },
      [
        {
          kind: "pole",
          at: 3,
          value: undefined,
          left: -Infinity,
          right: Infinity,
        },
      ],
    ],
    [
      "a hole in x²/x",
      divide(power(x, 2), x),
      {},
      [{ kind: "hole", at: 0, value: undefined, left: 0, right: 0 }],
    ],
    [
      "a hole in (x² − 1)/(x − 1)",
      divide(subtract(power(x, 2), 1), subtract(x, 1)),
      {},
      [{ kind: "hole", at: 1, value: undefined, left: 2, right: 2 }],
    ],
    [
      "a closed edge",
      sqrt(x),
      {},
      [{ kind: "edge", at: 0, value: 0, left: undefined, right: 0 }],
    ],
    [
      "two closed edges",
      sqrt(subtract(power(x, 2), 4)),
      {},
      [
        { kind: "edge", at: -2, value: 0, left: 0, right: undefined },
        { kind: "edge", at: 2, value: 0, left: undefined, right: 0 },
      ],
    ],
    [
      "an open edge",
      divide(x, sqrt(x)),
      {},
      [{ kind: "edge", at: 0, value: undefined, left: undefined, right: 0 }],
    ],
    [
      "a pole on one side",
      call(constants.ln, x),
      {},
      [
        {
          kind: "pole",
          at: 0,
          value: undefined,
          left: undefined,
          right: -Infinity,
        },
      ],
    ],
    [
      "a jump",
      divide(abs(x), x),
      {},
      [{ kind: "jump", at: 0, value: undefined, left: -1, right: 1 }],
    ],
    [
      "a lone point",
      multiply(sqrt(x), sqrt(negate(x))),
      {},
      [
        {
          kind: "isolated",
          at: 0,
          value: 0,
          left: undefined,
          right: undefined,
        },
      ],
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(
      specialPoints(node, scope, "x", -10, 10).points.map(rounded),
    ).toEqual(expected);
  });

  test("finite limits are exact where findLimit can find them", () => {
    const hole = divide(subtract(power(x, 2), 1), subtract(x, 1));
    const [point] = specialPoints(hole, {}, "x", -10, 10).points;
    expect([point!.left, point!.right]).toEqual([2, 2]);
  });

  test("a boundary that can't be solved is given back", () => {
    const tan = call(constants.tan, power(x, 3));
    expect(specialPoints(tan, {}, "x", -10, 10)).toEqual({
      points: [],
      unsolved: [ne(call(constants.cos, power(x, 3)), 0)],
    });
  });

  test("a boundary with too many solutions in the range is given back", () => {
    const tan = call(constants.tan, x);
    expect(specialPoints(tan, {}, "x", -1e6, 1e6)).toEqual({
      points: [],
      unsolved: [ne(call(constants.cos, x), 0)],
    });
  });
});

const roundPoint = ({ t, v }: CurvePoint): CurvePoint => ({
  t: round(t)!,
  v: round(v)!,
});

describe("compileCurve", () => {
  test("a square root starts exactly at its edge, with a dot", () => {
    const sample = compileCurve(sqrt(x), {}, "x")({ x: [-1, 1] }, 0.3);
    expect(sample.pieces).toHaveLength(1);
    expect(sample.pieces[0]![0]).toEqual({ t: 0, v: 0 });
    const piece = sample.pieces[0]!.map(roundPoint);
    expect(piece.at(-1)).toEqual({ t: 1, v: 1 });
    expect(sample.dots).toEqual([{ t: 0, v: 0 }]);
    expect(sample.holes).toEqual([]);
  });

  test.each([
    ["⁴√(16 − x⁴)", root(subtract(16, power(x, 4)), 4), 2],
    [
      "⁴√(5 − x⁴), at places floats miss",
      root(subtract(5, power(x, 4)), 4),
      5 ** 0.25,
    ],
  ])("%s ends at 0, with no hole there", (_, node, end) => {
    const sample = compileCurve(node, {}, "x")({ x: [-4, 4] }, 0.1);
    expect(sample.holes).toEqual([]);
    expect(sample.dots.map(roundPoint)).toEqual([
      { t: round(-end), v: 0 },
      { t: round(end), v: 0 },
    ]);
  });

  test("a pole splits the curve, each side running off to infinity", () => {
    const sample = compileCurve(divide(1, x), {}, "x")({ x: [-1, 1] }, 0.25);
    expect(sample.pieces).toHaveLength(2);
    expect(sample.pieces[0]!.at(-1)).toEqual({ t: 0, v: -Infinity });
    expect(sample.pieces[1]![0]).toEqual({ t: 0, v: Infinity });
    expect(sample.asymptotes).toEqual([0]);
  });

  test("a pole with a finite limit on one side has a hole there", () => {
    // 2^(1/x) runs into (0, 0) from the left and off to +∞ on the right.
    const sample = compileCurve(root(2, x), {}, "x")({ x: [-1, 1] }, 0.25);
    expect(roundPoint(sample.pieces[0]!.at(-1)!)).toEqual({ t: 0, v: 0 });
    expect(sample.holes.map(roundPoint)).toEqual([{ t: 0, v: 0 }]);
    expect(sample.asymptotes).toEqual([0]);
  });

  test.each([0.025, 0.00005])(
    "values overflowing beside a pole are no second pole, every %s",
    (step) => {
      // 2^(1/x) is past the largest float for x under 1/1024.
      const sample = compileCurve(
        root(2, x),
        {},
        "x",
      )({ x: [-0.01, 0.01] }, step);
      expect(sample.asymptotes).toEqual([0]);
      expect(sample.pieces).toHaveLength(2);
      expect(sample.pieces[1]![0]).toEqual({ t: 0, v: Infinity });
    },
  );

  test("a hole is an open circle where the pieces meet", () => {
    const sample = compileCurve(
      divide(power(x, 2), x),
      {},
      "x",
    )({ x: [-1, 1] }, 0.25);
    expect(sample.pieces).toHaveLength(2);
    expect(roundPoint(sample.pieces[0]!.at(-1)!)).toEqual({ t: 0, v: 0 });
    expect(roundPoint(sample.pieces[1]![0]!)).toEqual({ t: 0, v: 0 });
    expect(sample.holes.map(roundPoint)).toEqual([{ t: 0, v: 0 }]);
    expect(sample.asymptotes).toEqual([]);
  });

  test("tan x has a pole at every π/2 + kπ, solved exactly", () => {
    const sample = compileCurve(
      call(constants.tan, x),
      {},
      "x",
    )({ x: [-4, 4] }, 0.1);
    expect(sample.asymptotes.map(round)).toEqual(
      [-Math.PI / 2, Math.PI / 2].map(round),
    );
    expect(sample.pieces).toHaveLength(3);
  });

  test("sin x / sin x has a hole at every kπ", () => {
    const node = divide(call(constants.sin, x), call(constants.sin, x));
    const sample = compileCurve(node, {}, "x")({ x: [-4, 4] }, 0.1);
    expect(sample.holes.map(roundPoint)).toEqual([
      { t: round(-Math.PI), v: 1 },
      { t: 0, v: 1 },
      { t: round(Math.PI), v: 1 },
    ]);
  });

  test("ln|cos x| has a slowly growing pole at every π/2 + kπ", () => {
    const node = call(constants.ln, abs(call(constants.cos, x)));
    const sample = compileCurve(node, {}, "x")({ x: [-4, 4] }, 0.1);
    expect(sample.asymptotes.map(round)).toEqual(
      [-Math.PI / 2, Math.PI / 2].map(round),
    );
    expect(sample.pieces).toHaveLength(3);
    expect(sample.pieces[0]!.at(-1)!.v).toBe(-Infinity);
  });

  test("√(sin x) has a dot at each end of each piece", () => {
    const node = sqrt(call(constants.sin, x));
    const sample = compileCurve(node, {}, "x")({ x: [-4, 4] }, 0.1);
    expect(sample.dots.map(roundPoint)).toEqual([
      { t: round(-Math.PI), v: 0 },
      { t: 0, v: 0 },
      { t: round(Math.PI), v: 0 },
    ]);
  });

  // x³ inside a function can't be solved, so these are left to the search.
  const cubed = power(x, 3);

  test.each([0.1, 0.01, 0.003])(
    "an unsolved pole with a sign change breaks the curve, but has no asymptote, every %s",
    (step) => {
      const node = call(constants.tan, cubed);
      const sample = compileCurve(node, {}, "x")({ x: [1, 1.3] }, step);
      expect(sample.pieces).toHaveLength(2);
      expect(sample.pieces[0]!.at(-1)!.t).toBeCloseTo(
        Math.cbrt(Math.PI / 2),
        9,
      );
      expect(sample.asymptotes).toEqual([]);
      expect(sample.pieces[0]!.at(-1)!.v).toBe(Infinity);
      expect(sample.pieces[1]![0]!.v).toBe(-Infinity);
    },
  );

  test("an unsolved pole without a sign change breaks the curve, but has no asymptote", () => {
    // A pole where x³ = 1/8, at x = 1/2, between samples.
    const shifted = subtract(cubed, fraction(1, 8));
    const node = divide(1, power(call(constants.sin, shifted), 2));
    const sample = compileCurve(node, {}, "x")({ x: [-1, 1] }, 0.3);
    expect(sample.pieces).toHaveLength(2);
    expect(sample.pieces[0]!.at(-1)!.t).toBeCloseTo(0.5, 6);
    expect(sample.asymptotes).toEqual([]);
    expect(sample.pieces[0]!.at(-1)!.v).toBe(Infinity);
    expect(sample.pieces[1]![0]!.v).toBe(Infinity);
  });

  test("an unsolved pole landing on a sample breaks the curve, but has no asymptote", () => {
    const node = divide(1, power(call(constants.sin, cubed), 2));
    const sample = compileCurve(node, {}, "x")({ x: [-1, 1] }, 0.1);
    expect(sample.pieces).toHaveLength(2);
    expect(sample.pieces[0]!.at(-1)!.t).toBeCloseTo(0, 6);
    expect(sample.asymptotes).toEqual([]);
  });

  test("an unsolved edge is found numerically", () => {
    // √(sin x³) stops where x³ = π.
    const node = sqrt(call(constants.sin, cubed));
    const sample = compileCurve(node, {}, "x")({ x: [1, 1.8] }, 0.3);
    expect(sample.pieces).toHaveLength(1);
    expect(sample.pieces[0]!.at(-1)!.t).toBeCloseTo(Math.cbrt(Math.PI), 9);
  });

  test("a smooth curve is one piece through every sample", () => {
    const sample = compileCurve(
      call(constants.sin, x),
      {},
      "x",
    )({ x: [0, 1] }, 0.25);
    expect(sample.pieces.map((p) => p.map((q) => q.t))).toEqual([
      [0, 0.25, 0.5, 0.75, 1],
    ]);
    expect(sample.asymptotes).toEqual([]);
  });

  test("its range is given by the variable's name", () => {
    const sample = compileCurve(symbol("t"), {}, "t");
    expect(sample({ t: [0, 1] }, 1).pieces[0]).toEqual([
      { t: 0, v: 0 },
      { t: 1, v: 1 },
    ]);
    expect(() => sample({ x: [0, 1] }, 1)).toThrow("needs a range for t");
  });
});

describe("bands, where a curve is too dense to sample", () => {
  const sinOf = (node: Node) => call(constants.sin, node);
  const cosOf = (node: Node) => call(constants.cos, node);
  const doubling = power(2, x);
  const growing = power(constants.e, x);

  const sampled = (node: Node, range: [number, number], step: number) =>
    compileCurve(node, {}, "x")({ x: range }, step);

  test.each<[string, Node, [number, number], number, [number, number]]>([
    ["cos(2^x)", cosOf(doubling), [10, 15], 0.01, [-1, 1]],
    ["where 2^x overflows", cosOf(doubling), [10, 2000], 1, [-1, 1]],
    [
      "in time with the samples",
      sinOf(multiply(2, constants.pi, x)),
      [0.3, 99.3],
      1,
      [-1, 1],
    ],
    ["zoomed far out", sinOf(x), [-1e5, 1e5], 100, [-1, 1]],
    [
      "less than its bounds",
      add(sinOf(growing), cosOf(growing)),
      [8, 12],
      0.01,
      [-Math.SQRT2, Math.SQRT2],
    ],
    [
      "poles",
      call(constants.tan, doubling),
      [10, 15],
      0.01,
      [-Infinity, Infinity],
    ],
    [
      "poles one way",
      power(call(constants.sec, doubling), 2),
      [10, 15],
      0.01,
      [1, Infinity],
    ],
  ])("%s fills from lowest to highest", (_, node, range, step, [low, high]) => {
    const { pieces, bands } = sampled(node, range, step);
    expect(pieces).toEqual([]);
    expect(bands).toHaveLength(1);
    expect(bands[0]![0]!.t).toBe(range[0]);
    expect(bands[0]!.at(-1)!.t).toBe(range[1]);
    for (const band of bands[0]!) {
      expect(band.low).toBeCloseTo(low, 1);
      expect(band.high).toBeCloseTo(high, 1);
    }
  });

  test("a band as tall as the curve is there", () => {
    const { bands } = sampled(multiply(x, sinOf(doubling)), [10, 15], 0.01);
    for (const { t, low, high } of bands[0]!) {
      expect(Math.abs(high - t)).toBeLessThan(0.3);
      expect(Math.abs(low + t)).toBeLessThan(0.3);
    }
  });

  test("the pieces and bands meet, and cover the range once", () => {
    const { pieces, bands } = sampled(sinOf(divide(1, x)), [-1, 1], 0.001);
    expect(pieces).toHaveLength(2);
    expect(bands).toHaveLength(1);
    expect(pieces[0]!.at(-1)!.t).toBe(bands[0]![0]!.t);
    expect(bands[0]!.at(-1)!.t).toBe(pieces[1]![0]!.t);
  });

  test("where the samples land makes no difference", () => {
    const heights = [0.01, 0.0103, 0.0119, 0.0127].map((step) => {
      const { bands } = sampled(cosOf(doubling), [9, 14], step);
      return bands.flatMap((band) => band.flatMap((p) => [p.low, p.high]));
    });
    for (const each of heights) {
      expect(new Set(each.map((v) => Math.round(v * 20) / 20))).toEqual(
        new Set([-1, 1]),
      );
    }
  });

  test.each<[string, Node]>([
    ["a wave", sinOf(x)],
    ["a parabola", power(x, 2)],
    ["poles far apart", call(constants.tan, x)],
    ["a jump", divide(abs(x), x)],
    // Rounding makes it waver by about 10⁻¹⁶.
    ["rounding", subtract(add(power(sinOf(x), 2), power(cosOf(x), 2)), 1)],
  ])("%s has none", (_, node) => {
    expect(sampled(node, [-10, 10], 0.01).bands).toEqual([]);
  });

  test("peaks near each other are drawn as high as they go", () => {
    const { pieces, bands } = sampled(sinOf(x), [0, 100], 0.5);
    expect(bands).toEqual([]);
    const heights = pieces[0]!.map(({ v }) => v);
    const turns = heights.filter(
      (v, i) => v > (heights[i - 1] ?? 2) && v > (heights[i + 1] ?? 2),
    );
    expect(turns).toHaveLength(16);
    for (const v of turns) expect(v).toBeGreaterThan(0.995);
  });
});
