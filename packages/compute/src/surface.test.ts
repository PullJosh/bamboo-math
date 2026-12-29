import {
  abs,
  add,
  call,
  chain,
  constants,
  divide,
  gt,
  integer,
  lambda,
  le,
  lt,
  multiply,
  or,
  piecewise,
  power,
  sqrt,
  subtract,
  symbol,
  type Condition,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { expand } from "./expand.js";
import type { Scope } from "./scope.js";
import { compileSurface, type SurfaceSample } from "./surface.js";

const x = symbol("x");
const y = symbol("y");
const f = symbol("f");
const t = symbol("t");
const squares = add(power(x, 2), power(y, 2));
const dome = sqrt(subtract(1, squares));

/** `node` sampled over a square around 0. */
const sampled = (
  node: Node,
  half: number,
  step: number,
  heights?: readonly [number, number],
  scope: Scope = {},
) =>
  compileSurface(node, scope, ["x", "y"])(
    { x: [-half, half], y: [-half, half] },
    step,
    heights,
  );

const vertices = ({ positions }: SurfaceSample) =>
  Array.from({ length: positions.length / 3 }, (_, i) => [
    ...positions.slice(3 * i, 3 * i + 3),
  ]);

/** Each triangle's area seen from above, over 0 if it's counterclockwise. */
const areas = (sample: SurfaceSample) => {
  const at = vertices(sample);
  return Array.from({ length: sample.triangles.length / 3 }, (_, i) => {
    const [a, b, c] = [0, 1, 2].map((k) => at[sample.triangles[3 * i + k]!]!);
    return (
      ((b![0]! - a![0]!) * (c![1]! - a![1]!) -
        (c![0]! - a![0]!) * (b![1]! - a![1]!)) /
      2
    );
  });
};
const area = (sample: SurfaceSample) =>
  areas(sample).reduce((sum, each) => sum + each, 0);

/**
 * The sides of triangles that no other triangle shares. The two sides of a
 * crease have vertices of their own in the same places, which count as one.
 */
const openSides = (sample: SurfaceSample) => {
  const first = new Map<string, number>();
  const placeOf = vertices(sample).map((at, i) => {
    const key = at.join();
    if (!first.has(key)) first.set(key, i);
    return first.get(key)!;
  });
  const triangles = sample.triangles.map((i) => placeOf[i]!);
  const count = new Map<string, number>();
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = triangles.slice(i, i + 3) as unknown as number[];
    for (const side of [
      [a!, b!],
      [b!, c!],
      [c!, a!],
    ]) {
      const key = side.sort((p, q) => p - q).join();
      count.set(key, (count.get(key) ?? 0) + 1);
    }
  }
  return [...count].filter(([, n]) => n === 1).map(([key]) => key.split(","));
};

describe("a surface with no breaks", () => {
  const sample = sampled(add(x, multiply(2, y)), 1, 0.5);

  test("a vertex at each place on the grid, on the surface", () => {
    expect(vertices(sample)).toHaveLength(25);
    for (const [a, b, v] of vertices(sample)) expect(v).toBe(a! + 2 * b!);
    expect(sample.triangles).toHaveLength(4 * 4 * 2 * 3);
    expect(area(sample)).toBeCloseTo(4);
    expect(sample.rims).toEqual([]);
    expect(sample.breaks).toEqual([]);
  });

  test("normals point up, at right angles to it", () => {
    const length = Math.sqrt(6);
    for (let i = 0; i < sample.normals.length; i += 3) {
      expect(sample.normals[i]).toBeCloseTo(-1 / length);
      expect(sample.normals[i + 1]).toBeCloseTo(-2 / length);
      expect(sample.normals[i + 2]).toBeCloseTo(1 / length);
    }
  });

  test("triangles are counterclockwise from above", () => {
    expect(areas(sample).every((each) => each > 0)).toBe(true);
  });
});

test("ranges side by side meet with the same normals", () => {
  const surface = compileSurface(multiply(squares, x), {}, ["x", "y"]);
  /** Each vertex on x = 0.5, with its normal. */
  const seam = (from: number, to: number) => {
    const sample = surface({ x: [from, to], y: [-1, 1] }, 0.25);
    return vertices(sample).flatMap((at, i) =>
      at[0] === 0.5 ? [[...at, ...sample.normals.slice(3 * i, 3 * i + 3)]] : [],
    );
  };
  const [left, right] = [seam(-1, 0.5), seam(0.5, 2)];
  expect(left).toHaveLength(9);
  expect(right).toEqual(left);
});

describe("where to sample", () => {
  test("multiples of the step, and both ends", () => {
    const sample = compileSurface(x, {}, ["x", "y"])(
      { x: [-0.3, 1.2], y: [0, 1] },
      0.5,
    );
    const xs = new Set(vertices(sample).map(([a]) => a));
    expect([...xs].sort((a, b) => a! - b!)).toEqual([-0.3, 0, 0.5, 1, 1.2]);
  });

  test("the places listed", () => {
    const sample = compileSurface(x, {}, ["x", "y"])(
      { x: [0, 8], y: [0, 1] },
      { x: [-1, 1, 2, 4, 9], y: [] },
    );
    const xs = new Set(vertices(sample).map(([a]) => a));
    expect([...xs].sort((a, b) => a! - b!)).toEqual([0, 1, 2, 4, 8]);
  });

  test("a variable with no range, or a step of 0, throws", () => {
    const surface = compileSurface(x, {}, ["x", "y"]);
    expect(() => surface({ x: [0, 1] }, 1)).toThrow(TypeError);
    expect(() => surface({ x: [0, 1], y: [0, 1] }, 0)).toThrow(RangeError);
  });

  test("the variables hide the scope's values for them", () => {
    const sample = sampled(add(x, "a"), 1, 1, undefined, { x: 7, a: 3 });
    for (const [a, , v] of vertices(sample)) expect(v).toBe(a! + 3);
  });
});

describe("rims", () => {
  test.each([0.25, 0.1, 0.07])("a dome ends on its circle: step %d", (step) => {
    const sample = sampled(dome, 1.5, step);
    expect(sample.breaks).toEqual([]);
    expect(sample.rims).toHaveLength(1);
    const [rim] = sample.rims;
    expect(rim![0]!.at).toEqual(rim!.at(-1)!.at);
    for (const { at, v } of rim!) {
      expect(Math.hypot(...at)).toBeCloseTo(1, 12);
      expect(v).toBeCloseTo(0, 6);
    }
    // A polygon in the circle, short of π by about step²/2 at most.
    expect(area(sample)).toBeLessThan(Math.PI);
    expect(area(sample)).toBeGreaterThan(Math.PI - step ** 2);
    // Its only open sides are on the rim, so there are no cracks.
    const at = vertices(sample);
    for (const side of openSides(sample)) {
      for (const i of side) expect(at[Number(i)]![2]).toBeCloseTo(0, 6);
    }
  });

  test("a rim through a triangle's corners, bulging into the next", () => {
    const [rim, ...others] = sampled(dome, 2, 1).rims;
    expect(others).toEqual([]);
    // The circle's four points on the grid, two across the grid's diagonals.
    expect(rim).toHaveLength(7);
    const r = Math.SQRT1_2;
    const places = rim!.slice(1).map(({ at }) => at);
    for (const [a, b] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
      [-r, r],
      [r, -r],
    ]) {
      expect(
        places.filter(([u, v]) => Math.hypot(u - a!, v - b!) < 1e-9),
      ).toHaveLength(1);
    }
  });

  test("a boundary that can't be solved for x or y", () => {
    // √(sin(xy) + x + y − 1)
    const inside = add(call(constants.sin, multiply(x, y)), x, subtract(y, 1));
    const { rims } = sampled(sqrt(inside), 1, 0.1);
    expect(rims).toHaveLength(1);
    for (const { at, v } of rims[0]!) {
      const [a, b] = at;
      expect(Math.sin(a * b) + a + b).toBeCloseTo(1, 12);
      expect(v).toBeCloseTo(0, 6);
    }
  });

  test("a rim along the grid's own lines", () => {
    const sample = sampled(sqrt(x), 1, 0.5);
    expect(area(sample)).toBeCloseTo(2);
    expect(sample.rims).toHaveLength(1);
    expect(sample.rims[0]!.map(({ at }) => at[0])).toEqual([0, 0, 0, 0, 0]);
  });

  test("none on the edge of the range", () => {
    const sample = compileSurface(sqrt(x), {}, ["x", "y"])(
      { x: [0, 1], y: [0, 1] },
      0.5,
    );
    expect(sample.rims).toEqual([]);
    expect(area(sample)).toBeCloseTo(1);
  });
});

describe("breaks", () => {
  const pole = divide(1, subtract(x, y));

  test.each([
    ["through the grid's points", 0.25],
    ["between them", 0.23],
  ])("a pole %s", (_, step) => {
    const sample = sampled(pole, 1, step, [-3, 3]);
    expect(sample.rims).toEqual([]);
    expect(sample.breaks).toHaveLength(1);
    const [line] = sample.breaks;
    for (const [a, b] of line!) expect(a).toBeCloseTo(b, 12);
    const ends = [line![0]![0], line!.at(-1)![0]].sort((a, b) => a - b);
    expect(ends).toEqual([-1, 1]);
    // It's cut off at ±3, a third of a unit from the pole on each side.
    const heights = vertices(sample).map(([, , v]) => v!);
    expect(Math.max(...heights)).toBe(3);
    expect(Math.min(...heights)).toBe(-3);
    expect(area(sample)).toBeCloseTo((2 - 1 / 3) ** 2, 1);
    // No triangle joins the two sides.
    for (let i = 0; i < sample.triangles.length; i += 3) {
      const signs = [0, 1, 2].map((k) =>
        Math.sign(heights[sample.triangles[i + k]!]!),
      );
      expect(new Set(signs).size).toBe(1);
    }
  });

  test("without heights, a pole's vertices run off to ±∞", () => {
    const sample = sampled(pole, 1, 0.25);
    const heights = vertices(sample).map(([, , v]) => v!);
    expect(heights).toContain(Infinity);
    expect(heights).toContain(-Infinity);
    expect(heights.some(Number.isNaN)).toBe(false);
    expect(sample.normals.some(Number.isNaN)).toBe(false);
    expect(area(sample)).toBeCloseTo(4);
  });

  test("a pole with the same sign on both sides", () => {
    const squared = divide(
      1,
      add(power(x, 2), multiply(-2, x, y), power(y, 2)),
    );
    const sample = sampled(squared, 1, 0.23, [0, 9]);
    expect(sample.breaks).toHaveLength(1);
    expect(area(sample)).toBeCloseTo((2 - 1 / 3) ** 2, 1);
  });

  test("a pole at a single point", () => {
    const sample = sampled(divide(1, squares), 1, 0.25, [0, 9]);
    expect(sample.breaks).toEqual([]);
    expect(Math.max(...vertices(sample).map(([, , v]) => v!))).toBe(9);
    expect(area(sample)).toBeLessThan(4);
  });

  test("a logarithm runs off along its edge", () => {
    const sample = sampled(call(constants.ln, x), 1, 0.3, [-2, 2]);
    expect(sample.rims).toEqual([]);
    expect(sample.breaks).toHaveLength(1);
    // From x = e⁻² to 1.
    expect(area(sample)).toBeCloseTo(2 * (1 - Math.exp(-2)), 6);
  });

  test("a piecewise function is torn where its cases jump", () => {
    const sample = sampled(piecewise([[1, gt(x, y)]], 0), 1, 0.23);
    expect(sample.breaks).toHaveLength(1);
    expect(sample.rims).toHaveLength(2);
    expect(area(sample)).toBeCloseTo(4, 6);
    expect(new Set(vertices(sample).map(([, , v]) => v))).toEqual(
      new Set([0, 1]),
    );
  });

  test("a piecewise function is joined where its cases meet", () => {
    const sample = sampled(piecewise([[squares, lt(squares, 1)]], 1), 2, 0.23);
    expect(sample.breaks).toEqual([]);
    expect(sample.rims).toEqual([]);
  });

  test("a pole in one case of a piecewise function", () => {
    const node = piecewise([[pole, gt(x, y)]], 0);
    const sample = sampled(node, 1, 0.23, [-3, 3]);
    expect(sample.breaks).toHaveLength(1);
    const heights = vertices(sample).map(([, , v]) => v!);
    expect(Math.min(...heights)).toBe(0);
    expect(Math.max(...heights)).toBe(3);
  });

  test("a jump is torn, with a rim on each side", () => {
    const step = divide(abs(subtract(x, y)), subtract(x, y));
    const sample = sampled(step, 1, 0.25);
    expect(sample.breaks).toHaveLength(1);
    expect(sample.rims).toHaveLength(2);
    expect(sample.rims.map((rim) => rim[0]!.v).sort()).toEqual([-1, 1]);
    expect(new Set(vertices(sample).map(([, , v]) => v))).toEqual(
      new Set([-1, 1]),
    );
    expect(area(sample)).toBeCloseTo(4);
  });

  test("a hole is closed over", () => {
    const sample = sampled(divide(power(x, 2), x), 1, 0.5);
    expect(sample.breaks).toEqual([]);
    expect(sample.rims).toEqual([]);
    expect(area(sample)).toBeCloseTo(4);
    expect(vertices(sample)).toHaveLength(25);
    for (const [a, , v] of vertices(sample)) expect(v).toBeCloseTo(a!, 9);
  });

  test("where two boundaries cross", () => {
    const sample = sampled(divide(1, multiply(x, y)), 1, 0.3, [-5, 5]);
    expect(sample.breaks.flat().every(([a, b]) => Math.abs(a * b) < 1e-9)).toBe(
      true,
    );
    const heights = vertices(sample).map(([, , v]) => v!);
    expect(Math.max(...heights)).toBe(5);
    expect(sample.normals.some(Number.isNaN)).toBe(false);
  });
});

describe("where the value neared depends on the direction", () => {
  const third = divide(1, 3);
  /**
   * The open sides that aren't on the edge of the ranges, cut off at a height,
   * or straight up and down, so the ones at a hole.
   */
  const holesIn = (sample: SurfaceSample, half: number, most: number) => {
    const at = vertices(sample);
    return openSides(sample).filter((side) => {
      const [a, b] = side.map((i) => at[Number(i)]!) as [number[], number[]];
      const both = (k: number, value: number) =>
        a[k] === value && b[k] === value;
      if (both(2, most) || both(2, -most)) return false;
      if ([0, 1].some((k) => both(k, half) || both(k, -half))) return false;
      return Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!) > 1e-9;
    });
  };

  test.each<[string, Node]>([
    ["x/y", divide(x, y)],
    ["x/y²", divide(x, power(y, 2))],
    ["x/|y|", divide(x, abs(y))],
    ["xy/(x² + y²)", divide(multiply(x, y), squares)],
    ["(x + y)/(x − y)", divide(add(x, y), subtract(x, y))],
    ["x/(y − x²), along a curve", divide(x, subtract(y, power(x, 2)))],
    [
      "(x − ⅓)/(y − ⅓), off the grid",
      divide(subtract(x, third), subtract(y, third)),
    ],
    [
      "(x − ⅓)/(y − ⅓)², off the grid",
      divide(subtract(x, third), power(subtract(y, third), 2)),
    ],
  ])("%s has no holes", (_, node) => {
    for (const step of [0.5, 0.47, 0.1]) {
      const sample = sampled(node, 5, step, [-5, 5]);
      expect(sample.positions.some(Number.isNaN)).toBe(false);
      expect(sample.normals.some(Number.isNaN)).toBe(false);
      expect(holesIn(sample, 5, 5)).toEqual([]);
    }
  });

  test("x/y is straight up and down at the origin, to both heights", () => {
    const sample = sampled(divide(x, y), 1, 0.25, [-3, 3]);
    const heights = vertices(sample)
      .filter(([a, b]) => a === 0 && b === 0)
      .map(([, , v]) => v!);
    expect(Math.min(...heights)).toBe(-3);
    expect(Math.max(...heights)).toBe(3);
  });
});

describe("normals beside a crease or a rim", () => {
  /** How near each triangle's own normal is to its vertices', at worst. */
  const worstFacing = (sample: SurfaceSample) => {
    const at = vertices(sample);
    let worst = 1;
    for (let from = 0; from < sample.triangles.length; from += 3) {
      const corners = [...sample.triangles.slice(from, from + 3)];
      const [a, b, c] = corners.map((i) => at[i]!) as [
        number[],
        number[],
        number[],
      ];
      const [p, q] = [b, c].map((to) => to.map((n, k) => n - a[k]!)) as [
        number[],
        number[],
      ];
      const across = [
        p[1]! * q[2]! - p[2]! * q[1]!,
        p[2]! * q[0]! - p[0]! * q[2]!,
        p[0]! * q[1]! - p[1]! * q[0]!,
      ];
      for (const i of corners) {
        const dot = across.reduce(
          (sum, n, k) => sum + n * sample.normals[3 * i + k]!,
          0,
        );
        worst = Math.min(worst, dot / Math.hypot(...across));
      }
    }
    return worst;
  };

  test.each<[string, Node]>([
    ["√(x²)", sqrt(power(x, 2))],
    ["|x|", abs(x)],
    ["|x − ⅓|, off the grid", abs(subtract(x, divide(1, 3)))],
    ["|x − y|", abs(subtract(x, y))],
    ["|x| + |y|", add(abs(x), abs(y))],
  ])("each side of the crease of 5%s faces its own way", (_, node) => {
    const sample = sampled(multiply(5, node), 1, 0.25);
    expect(sample.rims).toEqual([]);
    expect(sample.breaks).toEqual([]);
    expect(worstFacing(sample)).toBeCloseTo(1, 4);
  });

  test("a rim faces outward, even where its chords cut across it", () => {
    const sample = sampled(sqrt(subtract(squares, 1)), 2, 0.3);
    const rim = vertices(sample).flatMap((at, i) =>
      at[2]! < 1e-6 ? [sample.normals[3 * i + 2]!] : [],
    );
    expect(rim.length).toBeGreaterThan(20);
    for (const up of rim) expect(up).toBeLessThan(0.5);
  });
});

describe("what has no area", () => {
  const third = divide(1, 3);
  const square = (node: Node, less: Node | number) =>
    power(subtract(node, less), 2);
  const none = (node: Node) => sqrt(multiply(-1, node));

  test.each<[string, Node, readonly number[]]>([
    ["√(−x² − y²)", none(squares), [0, 0, 0]],
    [
      "off the grid",
      add(1, none(add(square(x, third), square(y, divide(7, 10))))),
      [1 / 3, 0.7, 1],
    ],
    [
      "multiplied out",
      none(
        add(power(x, 2), multiply(divide(-2, 3), x), divide(1, 9), power(y, 2)),
      ),
      [1 / 3, 0, 0],
    ],
    [
      "at the upper bound of arcsin",
      call(constants.arcsin, add(1, squares)),
      [0, 0, Math.PI / 2],
    ],
    [
      "inside a hole in the surface",
      sqrt(multiply(squares, subtract(squares, 1))),
      [0, 0, 0],
    ],
  ])("a point: %s", (_, node, [a, b, v]) => {
    for (const step of [0.5, 0.1]) {
      const { points, lines } = sampled(node, 2, step);
      expect(lines).toEqual([]);
      expect(points).toHaveLength(1);
      expect(points[0]!.at[0]).toBeCloseTo(a!, 9);
      expect(points[0]!.at[1]).toBeCloseTo(b!, 9);
      expect(points[0]!.v).toBeCloseTo(v!, 9);
    }
  });

  test.each<[string, Node]>([
    ["just short of 0", none(add(squares, divide(1, 1_000_000)))],
    ["left out, by a logarithm", call(constants.ln, multiply(-1, squares))],
    ["part of the surface", sqrt(squares)],
    ["on the edge of the surface", dome],
  ])("no point: %s", (_, node) => {
    const { points, lines } = sampled(node, 2, 0.25);
    expect(points).toEqual([]);
    expect(lines).toEqual([]);
  });

  test("a point past the heights is left out", () => {
    const node = add(3, none(squares));
    expect(sampled(node, 1, 0.5, [-2, 2]).points).toEqual([]);
  });

  test("a line", () => {
    const node = add(x, none(square(x, y)));
    const { points, lines } = sampled(node, 1, 0.23);
    expect(points).toEqual([]);
    expect(lines).toHaveLength(1);
    for (const { at, v } of lines[0]!) {
      expect(at[0]).toBeCloseTo(at[1], 12);
      expect(v).toBeCloseTo(at[0], 12);
    }
    const ends = [lines[0]![0]!.v, lines[0]!.at(-1)!.v].sort((a, b) => a - b);
    expect(ends[0]).toBeCloseTo(-1);
    expect(ends[1]).toBeCloseTo(1);
  });

  const circle = subtract(squares, 1);
  test.each<[string, Node, (a: number, b: number) => number, boolean]>([
    ["a circle", none(power(circle, 2)), (a, b) => Math.hypot(a, b) - 1, true],
    [
      "a circle, multiplied out",
      none(expand(power(circle, 2))),
      (a, b) => Math.hypot(a, b) - 1,
      true,
    ],
    [
      "a parabola, multiplied out",
      none(expand(square(y, power(x, 2)))),
      (a, b) => b - a ** 2,
      false,
    ],
  ])("a line that bends: %s", (_, node, off, isClosed) => {
    for (const step of [0.5, 0.23, 0.0833]) {
      const { points, lines } = sampled(node, 2, step);
      expect(points).toEqual([]);
      expect(lines).toHaveLength(1);
      const [line] = lines;
      for (const { at, v } of line!) {
        expect(off(...at)).toBeCloseTo(0, 9);
        expect(v).toBe(0);
      }
      const [first, last] = [line![0]!.at, line!.at(-1)!.at];
      if (isClosed) expect(last).toEqual(first);
      else
        expect([first[0], last[0]].map(Math.abs)).toEqual([
          expect.closeTo(Math.SQRT2, 9),
          expect.closeTo(Math.SQRT2, 9),
        ]);
    }
  });

  test("no line where a surface's edge bends past its triangles", () => {
    const node = sqrt(multiply(squares, circle));
    for (const step of [0.5, 0.23]) {
      expect(sampled(node, 4, step).lines).toEqual([]);
    }
  });

  test("a line along the edge of the ranges only if it's alone there", () => {
    const over = (node: Node) =>
      compileSurface(node, {}, ["x", "y"])({ x: [-1, 0], y: [0, 1] }, 0.5);
    expect(over(none(power(x, 2))).lines).toHaveLength(1);
    expect(over(sqrt(x)).lines).toEqual([]);
  });
});

describe("where", () => {
  const over = (where: readonly Condition[], scope: Scope = {}) =>
    compileSurface(add(x, y), scope, ["x", "y"], { where })(
      { x: [-5, 5], y: [-5, 5] },
      0.3,
    );
  const infinity = constants.infinity;

  test.each<[string, readonly Condition[], number]>([
    ["a square", [chain(0, "le", x, "le", 4), chain(0, "le", y, "le", 4)], 16],
    ["a triangle", [chain(0, "le", x, "le", 4), chain(0, "le", y, "le", x)], 8],
    [
      "narrower than the grid",
      [chain(1, "le", x, "le", 1.1), chain(1.02, "le", y, "le", 1.12)],
      0.01,
    ],
    [
      "either of two strips",
      [or(chain(-2, "le", x, "le", -1), chain(1, "le", x, "le", 3))],
      30,
    ],
    ["with no end", [chain(0, "le", x, "le", infinity)], 50],
    ["nowhere", [le(x, -6)], 0],
  ])("%s", (_, where, expected) => {
    expect(area(over(where))).toBeCloseTo(expected, 9);
  });

  test("a curved region ends on its curve", () => {
    const { rims } = over([le(squares, 4)]);
    expect(rims).toHaveLength(1);
    for (const { at, v } of rims[0]!) {
      expect(Math.hypot(...at)).toBeCloseTo(2, 9);
      expect(v).toBeCloseTo(at[0] + at[1], 9);
    }
  });

  test("the scope's definitions and functions are followed", () => {
    const scope = { a: integer(2), f: lambda([t], multiply(2, t)) };
    const where = [
      chain(0, "le", x, "le", symbol("a")),
      chain(0, "le", y, "le", call(f, x)),
    ];
    expect(area(over(where, scope))).toBeCloseTo(4, 9);
  });

  test("added to the surface's own restrictions", () => {
    const sample = compileSurface(sqrt(x), {}, ["x", "y"], {
      where: [le(x, 1), chain(0, "le", y, "le", 1)],
    })({ x: [-3, 3], y: [-3, 3] }, 0.4);
    expect(area(sample)).toBeCloseTo(1, 9);
  });
});

test("the surface is cut off exactly at the heights", () => {
  const sample = sampled(squares, 2, 0.1, [1, 2]);
  const heights = vertices(sample).map(([, , v]) => v!);
  expect(Math.min(...heights)).toBe(1);
  expect(Math.max(...heights)).toBe(2);
  // The ring from radius 1 to √2.
  expect(area(sample)).toBeCloseTo(Math.PI, 1);
  for (const [a, b, v] of vertices(sample)) {
    expect(a! ** 2 + b! ** 2).toBeCloseTo(v!, 9);
  }
});

test("a rim is cut off at the heights too", () => {
  // √x + y along x = 0 has a height of y.
  const { rims } = sampled(add(sqrt(x), y), 1, 0.3, [-0.5, 0.5]);
  expect(rims).toHaveLength(1);
  const ends = [rims[0]![0]!.v, rims[0]!.at(-1)!.v].sort((a, b) => a - b);
  expect(ends[0]).toBeCloseTo(-0.5);
  expect(ends[1]).toBeCloseTo(0.5);
});

test("functions and definitions in the scope are followed", () => {
  const scope = { f: lambda([t], sqrt(t)), a: integer(1) };
  const inside = subtract("a", squares);
  const { rims } = sampled(call(f, inside), 1.5, 0.1, undefined, scope);
  expect(rims).toHaveLength(1);
});

test.each<[string, Node]>([
  ["no value anywhere", sqrt(subtract(-1, squares))],
  ["a symbol with no value", add(x, "q")],
])("nothing to draw: %s", (_, node) => {
  const sample = sampled(node, 1, 0.25);
  expect(sample.positions).toHaveLength(0);
  expect(sample.triangles).toHaveLength(0);
  expect(sample.rims).toEqual([]);
});
