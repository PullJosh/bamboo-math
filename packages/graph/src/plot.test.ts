import { compileRegion } from "@bamboo-math/compute";
import { and, gt, lt, power } from "@bamboo-math/structs";
import { expect, test } from "vitest";
import { clip, outline, type Place, type Window } from "./plot.js";

const window: Window = { x: [-1, 1], y: [-1, 1], scale: [100, 100] };

test.each<[string, Place[], Place[][]]>([
  [
    "inside",
    [
      [0, 0],
      [0.5, 0.5],
    ],
    [
      [
        [0, 0],
        [0.5, 0.5],
      ],
    ],
  ],
  [
    "through both sides",
    [
      [-2, 0],
      [2, 0],
    ],
    [
      [
        [-1, 0],
        [1, 0],
      ],
    ],
  ],
  [
    "out and back in",
    [
      [0, 0],
      [0, 2],
      [0.5, 2],
      [0.5, 0],
    ],
    [
      [
        [0, 0],
        [0, 1],
      ],
      [
        [0.5, 1],
        [0.5, 0],
      ],
    ],
  ],
  [
    "missing it",
    [
      [2, 0],
      [0, 2.5],
    ],
    [],
  ],
])("a line %s is cut at the window's edges", (_, points, expected) => {
  expect(clip(points, window)).toEqual(expected);
});

/** The area inside a loop, negative if it goes clockwise. */
const areaOf = (loop: readonly Place[]) =>
  loop.reduce((sum, [x, y], i) => {
    const [px, py] = loop.at(i - 1)!;
    return sum + (px * y - x * py) / 2;
  }, 0);

test.each([
  ["a triangle", and(lt("y", "x"), gt("y", 0)), 0.5],
  ["under a parabola", and(lt("y", power("x", 2)), gt("y", 0)), 2 / 3],
])("a region's outline has its area: %s", (_, relation, area) => {
  const sample = compileRegion(relation, {}, ["x", "y"])(
    { x: [-1, 1], y: [-1, 1] },
    0.02,
  );
  const loops = outline(sample);
  expect(loops.reduce((sum, loop) => sum + areaOf(loop), 0)).toBeCloseTo(
    area,
    3,
  );
});
