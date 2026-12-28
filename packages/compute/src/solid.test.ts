import {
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
    ["only a surface", eq(z, x), 1, 0.25, 0],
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
