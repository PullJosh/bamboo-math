import { describe, expect, test } from "vitest";
import {
  between,
  cameraOf,
  defaultOrbit,
  eyeOf,
  middleFrom,
  poseOf,
  smoothstep,
  type Frame,
  type Vec3,
} from "./camera";

const frame: Frame = { x: 0, y: 0, z: 0, scale: 50, width: 800, height: 600 };
/** Level with the graph, looking along y, and straight down on it. */
const level = { turn: 0, tilt: Math.PI / 2 };
const above = { turn: 0, tilt: 0 };

const rounded = (values: readonly number[]) =>
  values.map((value) => Math.round(value * 1000) / 1000 || 0);

describe("where places are on screen", () => {
  test.each<[string, Parameters<typeof poseOf>, Vec3, [number, number]]>([
    ["2D: the middle", [2, defaultOrbit], [0, 0, 0], [400, 300]],
    ["2D: x goes right", [2, defaultOrbit], [2, 0, 0], [500, 300]],
    ["2D: y goes up", [2, defaultOrbit], [0, 2, 0], [400, 200]],
    ["2D: height doesn't show", [2, defaultOrbit], [2, 0, 5], [500, 300]],
    ["1D: x goes right", [1, defaultOrbit], [-3, 0, 0], [250, 300]],
    ["1D: the plane is a line", [1, defaultOrbit], [1, 4, 0], [450, 300]],
    ["3D: the middle", [3, defaultOrbit], [0, 0, 0], [400, 300]],
    ["3D: z goes up", [3, level], [0, 0, 2], [400, 200]],
    ["immersed: the middle", [3, level, true], [0, 0, 0], [400, 300]],
  ])("%s", (_, pose, place, expected) => {
    const camera = cameraOf(frame, poseOf(...pose));
    expect(rounded(camera.project(place))).toEqual(expected);
  });

  test("nearer things look larger in 3D, and not in 2D", () => {
    const across = (dimension: 2 | 3) => {
      const camera = cameraOf(frame, poseOf(dimension, above));
      return camera.project([1, 0, 2])[0] - 400;
    };
    expect(across(3)).toBeGreaterThan(51);
    expect(across(2)).toBeCloseTo(50);
  });

  test.each([
    ["1D", poseOf(1, defaultOrbit)],
    ["2D", poseOf(2, defaultOrbit)],
    ["3D", poseOf(3, defaultOrbit)],
    ["immersed", poseOf(3, defaultOrbit, true, 2)],
    ["on the way", between(poseOf(2, above), poseOf(3, defaultOrbit), 0.4)],
  ])("the GPU's matrix agrees: %s", (_, pose) => {
    const camera = cameraOf(frame, pose);
    const [x, y, z]: Vec3 = [1.5, -0.7, 0.4];
    const clip = [0, 1, 2, 3].map((row) => {
      const m = camera.matrix;
      return m[row]! * x + m[4 + row]! * y + m[8 + row]! * z + m[12 + row]!;
    }) as [number, number, number, number];
    const onScreen = [
      (clip[0] / clip[3] + 1) * 400,
      (1 - clip[1] / clip[3]) * 300,
    ];
    const [px, py] = camera.project([x, y, z]);
    expect(onScreen[0]).toBeCloseTo(px, 2);
    expect(onScreen[1]).toBeCloseTo(py, 2);
    // Between the nearest and farthest places drawn.
    expect(clip[2] / clip[3]).toBeGreaterThan(0);
    expect(clip[2] / clip[3]).toBeLessThan(1);
  });
});

describe("the ball a 3D graph fades out in", () => {
  // It's 0.42 of 600 pixels in radius: 252, or 5.04 units.
  const camera = cameraOf(frame, poseOf(3, defaultOrbit));

  test("its size", () => {
    expect(camera.radius).toBeCloseTo(5.04);
    expect(camera.fadeStart).toBeCloseTo(3.6288);
  });

  test.each<[Vec3, number]>([
    [[0, 0, 0], 1],
    [[3.6, 0, 0], 1],
    [[0, 0, -3.6], 1],
    [[5.05, 0, 0], 0],
    [[3, 3, 3], 0],
  ])("how much shows at %j", (place, shown) => {
    expect(camera.fade(place)).toBeCloseTo(shown);
  });

  test("all of the screen shows in 2D", () => {
    const flat = cameraOf(frame, poseOf(2, defaultOrbit));
    expect(flat.fade([8, 6, 0])).toBe(1);
  });

  test("immersed, it's fog that hides things, by how far off they are", () => {
    const immersed = cameraOf(frame, poseOf(3, level, true));
    const [x, y, z] = immersed.eye;
    // The fog starts 500 pixels away, or 10 units, and ends at 4800.
    expect(immersed.fade([x, y + 9, z])).toBeCloseTo(1);
    expect(immersed.fade([x, y + 53, z])).toBeCloseTo(0.5, 1);
    expect(immersed.fade([x, y + 97, z])).toBeCloseTo(0);
  });
});

describe("looking around from one place", () => {
  test("the immersed camera is behind the middle of its view", () => {
    // It's 0.714 of 800 pixels away: 571.2, or 11.424 units.
    expect(rounded(eyeOf(frame, level))).toEqual([0, -11.424, 0]);
    expect(rounded(eyeOf(frame, above))).toEqual([0, 0, 11.424]);
  });

  test("turning moves the middle of the view, and not the camera", () => {
    const placed = { ...frame, x: 3, y: -2, z: 1 };
    const eye = eyeOf(placed, defaultOrbit);
    const turned = { turn: 1.2, tilt: 2 };
    const middle = middleFrom(eye, placed, turned);
    expect(middle.x).not.toBeCloseTo(3);
    expect(rounded(eyeOf({ ...placed, ...middle }, turned))).toEqual(
      rounded(eye),
    );
  });
});

describe("moving between views", () => {
  test("starts at one and ends at the other", () => {
    const [from, to] = [poseOf(2, above), poseOf(3, defaultOrbit, true, 4)];
    expect(between(from, to, 0)).toEqual(from);
    expect(between(from, to, 1)).toEqual(to);
    expect(between(from, to, 0.5)).toMatchObject({ immersion: 0.5, z: 2 });
  });

  test.each([
    [1, 0.01],
    [2, 0.01],
    [2, 0.3],
    [2, 0.7],
    [2, 1],
  ] as const)(
    "from %dD to 3D the plane reaches past the ball, %d of the way",
    (dimension, part) => {
      const from = poseOf(dimension, defaultOrbit);
      const pose = between(from, poseOf(3, defaultOrbit), part);
      const { half, radius } = cameraOf(frame, pose);
      expect(half[0]).toBeGreaterThanOrEqual(radius);
      expect(half[1]).toBeGreaterThanOrEqual(radius);
    },
  );

  test("turning between 1D and 2D, only fog ends the plane", () => {
    const part = between(poseOf(2, above), poseOf(1, above), 0.6);
    const camera = cameraOf(frame, { ...part, perspective: 0.9, open: 1 });
    // The fog ends 4800 pixels away, or 96 units, far past the screen's 6.
    expect(camera.radius).toBeCloseTo(96);
    expect(camera.half[1]).toBeCloseTo(96);
    expect(camera.fade([96, 0, 0])).toBeCloseTo(0);
  });

  test("toward 1D, the fog closes in on the x-axis", () => {
    // The axis is 2 units above the middle of the view.
    const low = { ...frame, y: -2 };
    const shownAt = (part: number, away: number) => {
      const pose = between(poseOf(2, above), poseOf(1, above), part);
      return cameraOf(low, { ...pose, open: 1 }).fade([0, 2 + away, 0]);
    };
    expect(shownAt(0, 5)).toBeCloseTo(1);
    // It's gone 9.6 units from the axis, a tenth as far as at first.
    expect(shownAt(0.9, 9.6)).toBeCloseTo(0);
    expect(shownAt(0.9, 5)).toBeLessThan(shownAt(0.9, 2));
    expect(shownAt(0.9, 1)).toBeCloseTo(1);
    // The axis itself never goes.
    expect(shownAt(1, 0)).toBe(1);
  });

  test("a snow globe's middle is always on the plane", () => {
    expect(poseOf(3, defaultOrbit, false, 4).z).toBe(0);
  });

  test.each([
    [-1, 0],
    [0, 0],
    [0.5, 0.5],
    [1, 1],
    [3, 1],
  ])("smoothstep from 0 to 1 at %d is %d", (value, expected) => {
    expect(smoothstep(0, 1, value)).toBe(expected);
  });
});
