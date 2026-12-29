import {
  abs,
  add,
  and,
  chain,
  divide,
  eq,
  ge,
  gt,
  integer,
  le,
  lt,
  multiply,
  ne,
  not,
  or,
  power,
  sqrt,
  subtract,
  symbol,
  system,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import type { Scope } from "./scope.js";
import { compileSolid, type SolidSample } from "./solid.js";

const [x, y, z] = [symbol("x"), symbol("y"), symbol("z")];
const zero = integer(0);
const flat = add(power(x, 2), power(y, 2));
const squares = add(flat, power(z, 2));

/** `node` sampled in a cube around 0. */
const sampled = (node: Node, half: number, step: number, scope: Scope = {}) =>
  compileSolid(node, scope, ["x", "y", "z"])(
    { x: [-half, half], y: [-half, half], z: [-half, half] },
    step,
  );

type Point = [number, number, number];
const vertex = (of: ArrayLike<number>, i: number): Point => [
  of[3 * i]!,
  of[3 * i + 1]!,
  of[3 * i + 2]!,
];
const allTriangles = ({ sides, ends }: SolidSample) => [
  ...sides.flatMap(({ triangles }) => [...triangles]),
  ...ends,
];

/** The volume enclosed, over 0 if triangles are counterclockwise from outside. */
function volumeOf(sample: SolidSample): number {
  const all = allTriangles(sample);
  let volume = 0;
  for (let i = 0; i < all.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) =>
      vertex(sample.positions, all[i + k]!),
    ) as [Point, Point, Point];
    volume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) -
        a[1] * (b[0] * c[2] - b[2] * c[0]) +
        a[2] * (b[0] * c[1] - b[1] * c[0])) /
      6;
  }
  return volume;
}

/** How many edges aren't crossed as often one way as the other. */
function gapsIn(sample: SolidSample): number {
  const all = allTriangles(sample);
  const name = (i: number) =>
    vertex(sample.positions, i)
      .map((v) => v + 0)
      .join();
  const edges = new Map<string, number>();
  for (let i = 0; i < all.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [name(all[i + k]!), name(all[i + ((k + 1) % 3)]!)];
      if (a === b) continue;
      const [key, way] = a < b ? [`${a} ${b}`, 1] : [`${b} ${a}`, -1];
      edges.set(key, (edges.get(key) ?? 0) + way);
    }
  }
  return [...edges.values()].filter((sum) => sum !== 0).length;
}

describe("the solid is closed, and as large as it should be", () => {
  // By name, the condition, half the cube's width, the step, and the volume.
  test.each<[string, Node, number, number, number]>([
    ["half the cube", gt(z, multiply(x, y)), 1, 0.13, 4],
    ["a ball", lt(squares, 1), 1.5, 0.1, (4 / 3) * Math.PI],
    ["all but a ball", gt(squares, 1), 1.5, 0.1, 27 - (4 / 3) * Math.PI],
    ["a cylinder", le(flat, 1), 1.5, 0.1, 3 * Math.PI],
    ["a slab", chain(-1, "lt", z, "le", 1), 2, 0.3, 32],
    ["a side on the grid", ge(z, 0), 1, 0.25, 4],
    [
      "a dome with a sharp rim",
      chain(0.05, "lt", z, "lt", subtract(1, flat)),
      1.5,
      0.1,
      (Math.PI * 0.95 ** 2) / 2,
    ],
    [
      "a corner between three planes",
      system(ge(x, 0.13), ge(y, 0.13), ge(z, 0.13)),
      1,
      0.2,
      0.87 ** 3,
    ],
    ["two slabs", or(gt(z, 1), lt(z, -1)), 2, 0.3, 32],
    ["not a half", not(gt(z, 0.5)), 1, 0.3, 6],
    [
      "a half of a ball",
      and(lt(squares, 1), gt(x, 0.01)),
      1.5,
      0.1,
      (2 / 3) * Math.PI - 0.0314,
    ],
    ["under a pole", lt(z, divide(1, subtract(x, y))), 1, 0.13, 4],
    ["the whole cube", lt(z, 9), 1, 0.3, 8],
    ["the whole cube but a plane", ne(z, x), 1, 0.25, 8],
    ["the whole cube but a line", gt(power(subtract(x, y), 2), 0), 1, 0.25, 8],
    ["above a hole", gt(z, divide(power(x, 2), x)), 1, 0.25, 4],
    ["nothing", gt(z, 9), 1, 0.3, 0],
    ["not a condition", add(x, y), 1, 0.25, 0],
  ])("%s", (_, node, half, step, volume) => {
    const sample = sampled(node, half, step);
    expect(gapsIn(sample)).toBe(0);
    expect(Math.abs(volumeOf(sample) - volume)).toBeLessThan(
      0.012 * Math.max(volume, 0.1),
    );
  });

  test("where a side stops having a value", () => {
    // Under a dome of radius 1, down to the bottom of the cube.
    const sample = sampled(lt(z, sqrt(subtract(1, flat))), 1.5, 0.1);
    const volume = 1.5 * Math.PI + (2 / 3) * Math.PI;
    expect(gapsIn(sample)).toBe(0);
    expect(Math.abs(volumeOf(sample) - volume)).toBeLessThan(0.02 * volume);
  });
});

test("a hole with no width leaves no wall", () => {
  const { positions, sides } = sampled(gt(z, divide(power(x, 2), x)), 1, 0.25);
  for (const i of sides[0]!.triangles) {
    const [px, , pz] = vertex(positions, i);
    expect(pz).toBeCloseTo(px, 5);
  }
});

test("a side is on the boundary, and faces out of the solid", () => {
  const { positions, normals, sides } = sampled(lt(squares, 1), 1.5, 0.2);
  expect(sides).toHaveLength(1);
  for (const i of sides[0]!.triangles) {
    const at = vertex(positions, i);
    expect(Math.hypot(...at)).toBeCloseTo(1, 5);
    const normal = vertex(normals, i);
    for (const k of [0, 1, 2]) expect(normal[k]).toBeCloseTo(at[k]!, 3);
  }
});

test("each relation has a side, included unless it's strict", () => {
  const { sides } = sampled(chain(-1, "lt", z, "le", 1), 2, 0.3);
  expect(sides.map(({ included }) => included)).toEqual([false, true]);
});

test("the ends are on the box alone", () => {
  const { positions, ends } = sampled(gt(z, multiply(x, y)), 1, 0.2);
  expect(ends.length).toBeGreaterThan(0);
  for (let i = 0; i < ends.length; i += 3) {
    const three = [0, 1, 2].map((k) => vertex(positions, ends[i + k]!));
    const onOne = [0, 1, 2].some((axis) =>
      [-1, 1].some((end) => three.every((at) => at[axis] === end)),
    );
    expect(onOne).toBe(true);
  }
});

test("the scope's values are used, but not for the variables", () => {
  const sample = sampled(gt(z, symbol("a")), 1, 0.3, { a: 0.5, z: 7 });
  expect(volumeOf(sample)).toBeCloseTo(2, 5);
});

test("places to sample at can be listed for each variable", () => {
  const sample = compileSolid(gt(z, zero), {}, ["x", "y", "z"])(
    { x: [0, 1], y: [0, 1], z: [-1, 1] },
    { x: [0.5], y: [], z: [-0.5, 0.25] },
  );
  expect(gapsIn(sample)).toBe(0);
  expect(volumeOf(sample)).toBeCloseTo(1, 6);
  expect(() =>
    compileSolid(gt(z, zero), {}, ["x", "y", "z"])({ x: [0, 1] }, 1),
  ).toThrow("The solid needs a range and step for y.");
});

test("a wall where values stop faces straight out, whatever the slope there", () => {
  // x^y has no real value over most of x < 0, so the solid has a wall at x = 0,
  // from where z = x^y down.
  const { positions, normals, sides } = sampled(lt(z, power(x, y)), 5, 0.5);
  const corners = sides.flatMap(({ triangles }) => [...triangles]);
  const wall = corners.filter((_, at) => {
    const first = at - (at % 3);
    const three = corners.slice(first, first + 3);
    return (
      three.every((i) => Math.abs(positions[3 * i]!) < 1e-3) &&
      three.every((i) => positions[3 * i + 1]! > 0) &&
      three.some((i) => positions[3 * i + 2]! < -0.1)
    );
  });
  expect(wall.length).toBeGreaterThan(100);
  const least = Math.min(...wall.map((i) => Math.abs(normals[3 * i]!)));
  expect(least).toBeCloseTo(1);
});

describe("an equation's surface", () => {
  /** How many triangles have each edge, by the places it goes between. */
  const edgesOf = ({ positions, sides }: SolidSample) => {
    const counts = new Map<string, number>();
    const name = (i: number) =>
      vertex(positions, i)
        .map((t) => (Math.round(t * 1e7) + 0).toString())
        .join();
    for (const { triangles } of sides) {
      for (let i = 0; i < triangles.length; i += 3) {
        const three = [...triangles.slice(i, i + 3)].map(name);
        for (const k of [0, 1, 2]) {
          const key = [three[k]!, three[(k + 1) % 3]!].sort().join(" ");
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
    }
    return [...counts.values()];
  };
  const areaOf = ({ positions, sides }: SolidSample) => {
    let area = 0;
    for (const { triangles } of sides) {
      for (let i = 0; i < triangles.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) =>
          vertex(positions, triangles[i + k]!),
        ) as [Point, Point, Point];
        const [u, v] = [b, c].map((p) => p.map((t, axis) => t - a[axis]!)) as [
          number[],
          number[],
        ];
        area +=
          Math.hypot(
            u[1]! * v[2]! - u[2]! * v[1]!,
            u[2]! * v[0]! - u[0]! * v[2]!,
            u[0]! * v[1]! - u[1]! * v[0]!,
          ) / 2;
      }
    }
    return area;
  };
  const furthest = ({ positions }: SolidSample, f: (p: Point) => number) => {
    let most = 0;
    for (let i = 0; i < positions.length / 3; i++) {
      most = Math.max(most, Math.abs(f(vertex(positions, i))));
    }
    return most;
  };
  const cubes = add(power(x, 3), power(y, 3), power(z, 3));
  const xyz = multiply(x, y, z);

  test("one that can't be solved for any variable", () => {
    const sample = sampled(eq(cubes, add(multiply(3, xyz), z)), 3, 0.25);
    expect(areaOf(sample)).toBeGreaterThan(36);
    const f = ([a, b, c]: Point) =>
      a ** 3 + b ** 3 + c ** 3 - 3 * a * b * c - c;
    expect(furthest(sample, f)).toBeLessThan(1e-9);
    expect(sample.sides).toHaveLength(1);
    expect(sample.ends).toHaveLength(0);
  });

  test("a sphere has no gaps, its area, and normals out from the middle", () => {
    const sample = sampled(eq(squares, 4), 3, 0.2);
    expect(edgesOf(sample).every((count) => count === 2)).toBe(true);
    expect(areaOf(sample)).toBeCloseTo(16 * Math.PI, 0);
    for (let i = 0; i < sample.positions.length / 3; i++) {
      const [at, normal] = [sample.positions, sample.normals].map((of) =>
        vertex(of, i),
      ) as [Point, Point];
      const along = at.reduce((sum, t, axis) => sum + t * normal[axis]!, 0);
      expect(along).toBeCloseTo(2, 3);
    }
  });

  // These only come down to 0, with no change of sign.
  test("one its sides only touch on", () => {
    const sample = sampled(eq(power(subtract(squares, 4), 2), 0), 3, 0.2);
    expect(edgesOf(sample).every((count) => count === 2)).toBe(true);
    expect(areaOf(sample)).toBeCloseTo(16 * Math.PI, 0);
  });

  test("a pole isn't one", () => {
    expect(sampled(eq(divide(1, subtract(x, y)), 0), 3, 0.25).sides).toEqual(
      [],
    );
    // Only x − y = 1/2 is.
    const sample = sampled(eq(divide(1, subtract(x, y)), 2), 3, 0.25);
    expect(furthest(sample, ([a, b]) => a - b - 0.5)).toBeLessThan(1e-9);
  });

  test("one that stops where its sides stop having values", () => {
    // √x = y is half a parabola, from x = 0 on, with a height of 6.
    const sample = sampled(eq(sqrt(x), y), 3, 0.2);
    expect(furthest(sample, ([a, b]) => Math.sqrt(a) - b)).toBeLessThan(1e-6);
    // Its length up to x = 3.
    const length =
      (2 * Math.sqrt(3) * Math.sqrt(13) + Math.asinh(2 * Math.sqrt(3))) / 4;
    expect(areaOf(sample)).toBeGreaterThan(6 * length * 0.98);
    expect(areaOf(sample)).toBeLessThan(6 * length * 1.01);
  });

  test("only where all else in its chain holds", () => {
    // Half of a slanted square 2 across and 2√2 long.
    const sample = sampled(chain(z, "eq", x, "lt", y), 1, 0.25);
    expect(areaOf(sample)).toBeCloseTo(2 * Math.SQRT2, 5);
    expect(furthest(sample, ([a, , c]) => a - c)).toBeLessThan(1e-9);
    expect(sampled(chain(z, "eq", x, "lt", y, "eq", 9), 1, 0.25)).toMatchObject(
      { sides: [], lines: [] },
    );
  });

  test("one with no solutions", () => {
    expect(sampled(eq(squares, -1), 3, 0.5).sides).toEqual([]);
  });
});

describe("what has no volume", () => {
  /** The places along each line, as triples. */
  const linesOf = ({ lines }: SolidSample) =>
    lines.map((line) =>
      Array.from({ length: line.length / 3 }, (_, i) => vertex(line, i)),
    );
  const lengthOf = (sample: SolidSample) =>
    linesOf(sample).reduce(
      (sum, line) =>
        sum +
        line
          .slice(1)
          .reduce(
            (all, p, i) =>
              all + Math.hypot(...p.map((t, axis) => t - line[i]![axis]!)),
            0,
          ),
      0,
    );

  test("two equations are the lines where they meet", () => {
    const sample = sampled(chain(x, "eq", y, "eq", z), 1, 0.23);
    expect(sample.sides).toEqual([]);
    expect(lengthOf(sample)).toBeCloseTo(2 * Math.sqrt(3), 6);
    for (const [a, b, c] of linesOf(sample).flat()) {
      expect(Math.hypot(a - b, b - c)).toBeLessThan(1e-9);
    }
    // A circle around the sphere, 1 from the middle and up from there.
    const circle = sampled(and(eq(squares, 2), eq(z, 1)), 2, 0.2);
    expect(lengthOf(circle)).toBeCloseTo(2 * Math.PI, 1);
  });

  test("three are points", () => {
    const { points, lines } = sampled(
      and(eq(z, x), eq(x, y), eq(add(x, y), 1)),
      1,
      0.23,
    );
    expect(lines).toEqual([]);
    expect([...points].map((t) => t.toFixed(6))).toEqual(
      Array(3).fill("0.500000"),
    );
  });

  test("a line stops where all else stops holding", () => {
    const sample = sampled(chain(x, "eq", y, "eq", z, "lt", 0), 1, 0.23);
    expect(lengthOf(sample)).toBeCloseTo(Math.sqrt(3), 6);
  });

  // None has a surface, and neither point nor line is on the grid.
  test.each<[string, Node]>([
    ["an equation's", eq(add(abs(subtract(x, 0.1)), abs(y), abs(z)), 0)],
    ["≤'s", le(add(power(subtract(x, 0.1), 2), power(y, 2), power(z, 2)), 0)],
  ])("%s lone point", (_, condition) => {
    const { points, lines, sides } = sampled(condition, 1, 0.23);
    expect([sides, lines]).toEqual([[], []]);
    expect(points).toHaveLength(3);
    expect(points[0]).toBeCloseTo(0.1, 6);
    expect(Math.hypot(points[1]!, points[2]!)).toBeLessThan(1e-6);
  });

  test.each<[string, Node]>([
    ["an equation's", eq(add(abs(subtract(x, 0.1)), abs(z)), 0)],
    ["≤'s", le(add(power(subtract(x, 0.1), 2), power(z, 2)), 0)],
  ])("%s lone line", (_, condition) => {
    const sample = sampled(condition, 1, 0.23);
    expect(sample.points).toHaveLength(0);
    expect(lengthOf(sample)).toBeCloseTo(2, 5);
    for (const [a, , c] of linesOf(sample).flat()) {
      expect(Math.hypot(a - 0.1, c)).toBeLessThan(1e-6);
    }
  });

  test.each<[string, Node, boolean]>([
    ["what ≠ leaves out", ne(z, x), false],
    ["what a strict one leaves out", gt(power(subtract(x, z), 2), 0), false],
    ["all there is of ≤", le(power(subtract(x, z), 2), 0), true],
  ])("a sheet: %s", (_, condition, included) => {
    const { sheets, sides, positions } = sampled(condition, 1, 0.23);
    expect(sides).toEqual([]);
    expect(sheets.map((sheet) => sheet.included)).toEqual([included]);
    const places = [...sheets[0]!.triangles].map((p) => vertex(positions, p));
    expect(places.length).toBeGreaterThan(100);
    for (const [a, , c] of places) expect(Math.abs(a - c)).toBeLessThan(1e-6);
  });
});

test.each<[string, Node]>([
  ["|x| = x", eq(abs(x), x)],
  ["x = |x|", eq(x, abs(x))],
])("%s fills the space it holds all through", (_, condition) => {
  const { filled, sides, positions } = sampled(condition, 1.01, 0.23);
  expect(sides).toHaveLength(1);
  // Its one side is right where it starts, not only near it on the grid.
  for (const p of sides[0]!.triangles) {
    expect(positions[3 * p]).toBeCloseTo(0, 6);
  }
  const xs = [...filled!.triangles].map((p) => filled!.positions[3 * p]!);
  expect(Math.min(...xs)).toBeCloseTo(0, 6);
  expect(Math.max(...xs)).toBe(1.01);
});

test("one that holds only on a surface fills nothing", () => {
  expect(sampled(eq(z, x), 1, 0.25).filled).toBeUndefined();
});
