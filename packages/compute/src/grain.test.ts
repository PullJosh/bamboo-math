import { add, call, constants, eq, lt, multiply } from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { grainOf } from "./grain.js";
import { compileRegion } from "./region.js";

/** Each triangle's middle, how its phase changes, and its share there. */
function trianglesOf(grain: ReturnType<typeof grainOf>) {
  const { positions, phases, shares, triangles } = grain;
  return Array.from({ length: triangles.length / 3 }, (_, n) => {
    const [a, b, c] = [0, 1, 2].map((k) => triangles[3 * n + k]!) as [
      number,
      number,
      number,
    ];
    const by = (p: number, axis: number) =>
      positions[2 * p + axis]! - positions[2 * a + axis]!;
    const area = by(b, 0) * by(c, 1) - by(c, 0) * by(b, 1);
    const [toB, toC] = [phases[b]! - phases[a]!, phases[c]! - phases[a]!];
    const middle = [0, 1].map(
      (axis) => positions[2 * a + axis]! + (by(b, axis) + by(c, axis)) / 3,
    ) as [number, number];
    return {
      middle,
      change: [
        (toB * by(c, 1) - toC * by(b, 1)) / area,
        (toC * by(b, 0) - toB * by(c, 0)) / area,
      ] as const,
      share: (shares[a]! + shares[b]! + shares[c]!) / 3,
    };
  });
}

const square = [[[-1, -1] as const, [1, 1] as const]] as const;
const options = { long: 0.05, past: 0 };

describe("which way lines too close to see go", () => {
  // Across each, by its angle in degrees, whatever the real waves' length.
  test.each([
    [0, 1e-3],
    [30, 1e-3],
    [45, 1e-3],
    [90, 1e-3],
    [120, 1e-3],
    [30, 1e-5],
    [30, 0.03],
  ])("straight ones at %d°, %d apart", (degrees, apart) => {
    const turn = (degrees * Math.PI) / 180;
    const [x, y] = [Math.cos(turn), Math.sin(turn)];
    const grain = grainOf(
      (u, v) => Math.sin((2 * Math.PI * (u * x + v * y)) / apart),
      square,
      options,
    );
    for (const { change, share } of trianglesOf(grain)) {
      const [p, q] = change;
      expect(Math.hypot(p, q)).toBeCloseTo(1 / 0.05, 0);
      expect(Math.abs(p * y - q * x)).toBeLessThan(0.02 * Math.hypot(p, q));
      expect(Math.abs(share - 0.5)).toBeLessThan(0.1);
    }
  });

  test("circles", () => {
    const grain = grainOf(
      (u, v) => Math.sin(3000 * (u * u + v * v)),
      [
        [
          [1, 1],
          [3, 3],
        ],
      ],
      options,
    );
    for (const { middle, change } of trianglesOf(grain)) {
      const [u, v] = middle;
      const [p, q] = change;
      const size = Math.hypot(u, v) * Math.hypot(p, q);
      expect(size).toBeGreaterThan(0);
      expect(Math.abs(p * v - q * u)).toBeLessThan(0.05 * size);
    }
  });

  // From waves about as long as they're drawn to some a millionth of that.
  test.each([10, 100, 1000, 10_000])("circles out to %d", (far) => {
    const grain = grainOf(
      (u, v) => Math.sin(30 * (u * u + v * v)) - 0.9,
      [
        [
          [0.2 * far, 0.3 * far],
          [far, 0.7 * far],
        ],
      ],
      { long: far / 50, past: 0 },
    );
    for (const { middle, change, share } of trianglesOf(grain)) {
      const [u, v] = middle;
      const [p, q] = change;
      const size = Math.hypot(u, v) * Math.hypot(p, q);
      expect(size).toBeGreaterThan(0);
      expect(Math.abs(p * v - q * u)).toBeLessThan(0.05 * size);
      // sin is over 0.9 for this much of each wave.
      expect(Math.abs(share - Math.acos(0.9) / Math.PI)).toBeLessThan(0.1);
    }
  });

  test("no place is left out by chance", () => {
    const grain = grainOf(
      (u, v) => Math.sin(30 * (u * u + v * v)) - 0.9,
      [
        [
          [-1000, -700],
          [1000, -100],
        ],
      ],
      { long: 5.4, past: 0 },
    );
    const found = trianglesOf(grain);
    expect(found.length).toBeGreaterThan(15_000);
    expect(found.filter(({ share }) => share === 0.5)).toEqual([]);
  });

  test("nothing's said where they cross each other", () => {
    const grain = grainOf(
      (u, v) => Math.sin(3000 * u) * Math.sin(3000 * v),
      square,
      options,
    );
    expect(new Set(grain.phases)).toEqual(new Set([0]));
    expect(new Set(grain.shares)).toEqual(new Set([0.5]));
  });
});

test("how evenly a wave's lines are spaced", () => {
  // At a height v, cos(1000u) is under it for this much of each wave.
  const grain = grainOf((u, v) => v - Math.cos(1000 * u), square, options);
  for (const { middle, share } of trianglesOf(grain)) {
    const [, v] = middle;
    if (Math.abs(v) > 0.9) continue;
    expect(Math.abs(share - (1 - Math.acos(v) / Math.PI))).toBeLessThan(0.1);
  }
});

test("it's in the same place whatever the range", () => {
  const grains = [
    [-1, 1],
    [-0.3, 1.7],
  ].map(([from, to]) =>
    grainOf(
      (u) => Math.sin(1000 * u),
      [
        [
          [from!, 0],
          [to!, 0.1],
        ],
      ],
      options,
    ),
  );
  for (const { positions, phases } of grains) {
    for (const [p, phase] of phases.entries()) {
      const off = Math.abs(phase) - Math.abs(positions[2 * p]!) / 0.05;
      expect(Math.abs(off - Math.round(off))).toBeLessThan(0.02);
    }
  }
});

test.each([
  ["an equation", eq],
  ["an inequality", lt],
])("%s has it if it's asked for", (_, relation) => {
  const input = relation(
    add("x", "y"),
    call(constants.sin, multiply(1000, add("x", multiply(-1, "y")))),
  );
  const sample = compileRegion(input, {}, ["x", "y"]);
  const ranges = { x: [-2, 2], y: [-2, 2] } as const;
  expect(sample(ranges, 0.05).grain).toBeUndefined();
  const { grain } = sample(ranges, 0.05, options);
  const found = trianglesOf(grain!);
  expect(found.length).toBeGreaterThan(100);
  for (const { change } of found) {
    expect(Math.abs(change[0] + change[1])).toBeLessThan(1);
    expect(Math.abs(change[0])).toBeGreaterThan(10);
  }
});
