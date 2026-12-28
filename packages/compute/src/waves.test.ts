import {
  abs,
  add,
  call,
  constants,
  divide,
  eq,
  gt,
  lt,
  multiply,
  power,
  sqrt,
  subtract,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { compileSolid, compileSurface, type FilledSpace } from "./index.js";

const sin = (node: Node) => call(constants.sin, node);
const xy = multiply("x", "y");
const xyz = multiply("x", "y", "z");
/** Waves far closer together than any grid here. */
const waves = sin(multiply(1000, xy));
const box = { x: [-5, 5], y: [-5, 5], z: [-5, 5] } as const;

const surface = (node: Node, step = 0.1) =>
  compileSurface(node, {}, ["x", "y"])(box, step, box.z);
const solid = (node: Node, step = 0.25) =>
  compileSolid(node, {}, ["x", "y", "z"])(box, step);

/**
 * The volume triangles enclose. One facing the wrong way, or a hole, would
 * change it.
 */
function volume({
  positions: p,
  triangles,
}: Pick<FilledSpace, "positions" | "triangles">): number {
  let total = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => {
      const o = 3 * triangles[i + k]!;
      return [p[o]!, p[o + 1]!, p[o + 2]!];
    }) as [number[], number[], number[]];
    total +=
      a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) +
      a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) +
      a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!);
  }
  return total / 6;
}

describe("a surface with waves too fast to sample", () => {
  test.each<[string, Node, number]>([
    ["level waves", waves, 200],
    ["waves on a slope", add(divide("x", 2), waves), 200],
    ["cut off by the heights", multiply(20, waves), 1000],
    ["running off at poles", call(constants.tan, multiply(1000, xy)), 1000],
    // It rises so steeply from 0 that samples only come near there, so it
    // seems to start a little higher.
    ["with gaps between them", sqrt(waves), 90],
    [
      "over only a disc",
      add(
        multiply(0, sqrt(subtract(16, add(power("x", 2), power("y", 2))))),
        waves,
      ),
      2 * Math.PI * 16,
    ],
  ])("fills the space they go through: %s", (_, node, expected) => {
    const { filled } = surface(node);
    expect(volume(filled!) / expected).toBeGreaterThan(0.94);
    expect(volume(filled!) / expected).toBeLessThan(1.06);
  });

  test("those side by side meet", () => {
    const sample = compileSurface(sin(multiply(50, xy)), {}, ["x", "y"]);
    const places = Array.from({ length: 81 }, (_, i) => (i - 40) / 8);
    const step = { x: places, y: places };
    /** The heights of its top along x = 2, by y. */
    const topAlong = (x: [number, number]) => {
      const { positions: p } = sample({ x, y: [1, 4] }, step).filled!;
      const tops = new Map<number, number>();
      for (let i = 0; i < p.length; i += 3) {
        if (p[i] === 2)
          tops.set(p[i + 1]!, Math.max(tops.get(p[i + 1]!) ?? 0, p[i + 2]!));
      }
      return [...tops].sort(([a], [b]) => a - b);
    };
    const [left, right] = [topAlong([0, 2]), topAlong([2, 5])];
    expect(left).toHaveLength(25);
    for (const [i, [y, top]] of left.entries()) {
      expect(right[i]![0]).toBe(y);
      expect(Math.abs(right[i]![1] - top)).toBeLessThan(0.02);
    }
  });

  test("the rest of it is still a surface", () => {
    // Slow for x < 0, and fast far past it.
    const { positions, filled } = surface(
      sin(call(constants.exp, multiply(2, "x"))),
    );
    const reach = (p: Float64Array) => {
      const xs = p.filter((_, i) => i % 3 === 0);
      return [Math.min(...xs), Math.max(...xs)] as const;
    };
    expect(reach(positions)[0]).toBe(-5);
    expect(reach(filled!.positions)[0]).toBeGreaterThan(0.7);
    expect(reach(filled!.positions)[1]).toBe(5);
  });

  test.each<[string, Node]>([
    ["slow waves", sin(xy)],
    ["a steep one", power("x", 5)],
    ["one with a pole", divide(1, subtract("x", "y"))],
    ["many poles", call(constants.tan, xy)],
    ["a crease", abs(xy)],
    ["an edge", sqrt(subtract(9, power("x", 2)))],
    ["rounding", subtract(add("x", 1e9), 1e9)],
  ])("none is filled for %s", (_, node) => {
    expect(surface(node).filled).toBeUndefined();
  });
});

describe("a boundary in space with waves too fast to sample", () => {
  const tilted = add("x", "y", "z");
  test.each<[string, Node, number]>([
    // Between x + y + z = −1 and 1, which cut a hexagon through the box.
    ["as far as they go", eq(sin(multiply(1000, xyz)), tilted), 149],
    ["all of it", eq(sin(multiply(1000, xyz)), 0), 1000],
  ])(
    "fills what an equation's surface goes through: %s",
    (_, node, expected) => {
      const { filled } = solid(node);
      expect(volume(filled!) / expected).toBeGreaterThan(0.93);
      expect(volume(filled!) / expected).toBeLessThan(1.07);
    },
  );

  test("fills an inequality's solid as far as it goes", () => {
    const { positions, sides, ends } = solid(lt("z", waves));
    const triangles = Uint32Array.from([...sides[0]!.triangles, ...ends]);
    expect(volume({ positions, triangles }) / 600).toBeGreaterThan(0.97);
    expect(volume({ positions, triangles }) / 600).toBeLessThan(1.03);
  });

  test.each<[string, Node]>([
    ["a sphere", eq(add(power("x", 2), power("y", 2), power("z", 2)), 9)],
    [
      "slow waves",
      eq(add(sin(symbol("x")), sin(symbol("y")), sin(symbol("z"))), 0),
    ],
    ["fast waves far from 0", eq(add(10, waves, multiply("z", "z")), 0)],
  ])("nothing is filled for %s", (_, node) => {
    expect(solid(node).filled).toBeUndefined();
  });

  test("an inequality's own solid isn't given as filled", () => {
    expect(solid(gt(waves, "z")).filled).toBeUndefined();
  });
});
