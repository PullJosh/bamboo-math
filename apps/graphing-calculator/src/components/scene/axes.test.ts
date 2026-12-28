import { describe, expect, test } from "vitest";
import { axes, gridStep, majorStep, minorsIn } from "./axes";
import {
  cameraOf,
  defaultOrbit,
  poseOf,
  type Dimension,
  type Frame,
} from "./camera";

const frame: Frame = { x: 0, y: 0, z: 0, scale: 50, width: 800, height: 600 };

/** What's written on the graph, by the name of the axis it's on. */
const writtenOn = (axis: string, dimension: Dimension, at: Partial<Frame>) =>
  axes(cameraOf({ ...frame, ...at }, poseOf(dimension, defaultOrbit)), 1)
    .labels.filter((label) => !label.axis && label.of.startsWith(axis))
    .map(({ text }) => text);

describe("the grid's steps", () => {
  test.each([
    [50, 80, 2],
    [80, 80, 1],
    [81, 80, 1],
    [20, 80, 5],
    [1000, 80, 0.1],
    [0.01, 80, 10000],
  ])("%d pixels a unit, at least %d pixels apart: %d", (scale, min, step) => {
    expect(gridStep(scale, min)).toBeCloseTo(step);
  });

  test.each([
    [1, 5],
    [2, 4],
    [5, 5],
    [0.2, 4],
    [100, 5],
  ])("a step of %d has %d smaller ones", (major, minors) => {
    expect(minorsIn(major)).toBe(minors);
  });
});

describe("the numbers on the axes", () => {
  test("2D has x and y, with no 0 where they cross", () => {
    expect(writtenOn("x", 2, {})).toEqual([
      "−8",
      "−6",
      "−4",
      "−2",
      "2",
      "4",
      "6",
      "8",
    ]);
    expect(writtenOn("y", 2, {})).toEqual(["−6", "−4", "−2", "2", "4", "6"]);
    expect(writtenOn("z", 2, {})).toEqual([]);
  });

  test("1D has only x, with its 0", () => {
    expect(writtenOn("x", 1, { x: 3 })).toEqual([
      "−4",
      "−2",
      "0",
      "2",
      "4",
      "6",
      "8",
      "10",
    ]);
    expect(writtenOn("y", 1, {})).toEqual([]);
  });

  test("3D has z too, and all three names", () => {
    expect(writtenOn("z", 3, {})).toEqual(["−4", "−2", "2", "4"]);
    const { labels } = axes(cameraOf(frame, poseOf(3, defaultOrbit)), 1);
    const names = labels.filter(({ axis }) => axis).map(({ text }) => text);
    expect(names).toEqual(["x", "y", "z"]);
  });

  test("3D ones change sides, by twice how far they are across", () => {
    const labelAt = (turn: number) =>
      axes(cameraOf(frame, poseOf(3, { turn, tilt: 1.15 })), 1).labels.find(
        ({ of }) => of === "x2",
      )!;
    const turns = Array.from({ length: 63 }, (_, i) => i / 10);
    const at = turns.map(labelAt).filter((label) => label !== undefined);
    expect(new Set(at.map(({ side }) => side))).toEqual(new Set([1, -1]));
    // On the same side of the axis, whichever it is, they're below or left.
    for (const { side, across } of at) {
      expect(side * across[1] - 0.6 * side * across[0]).toBeGreaterThan(0);
    }
  });

  test("they have no floating-point noise", () => {
    expect(writtenOn("x", 2, { scale: 1000, x: 0.3, width: 500 })).toEqual([
      "0.1",
      "0.2",
      "0.3",
      "0.4",
      "0.5",
    ]);
    expect(majorStep(1000)).toBeCloseTo(0.1);
  });
});
