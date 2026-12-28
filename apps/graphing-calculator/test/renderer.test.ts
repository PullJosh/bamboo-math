import { afterEach, describe, expect, test } from "vitest";
import {
  cameraOf,
  poseOf,
  type Frame,
  type Vec3,
} from "../src/components/scene/camera";
import { Renderer } from "../src/components/scene/renderer";
import {
  colorOf,
  Shapes,
  surfaceMesh,
  type Solid,
  sheet,
  type SolidPart,
} from "../src/components/scene/shapes";
import { gpuProblems } from "./gpu";
import { pictureOf } from "./pictures";

const frame: Frame = { x: 0, y: 0, z: 0, scale: 50, width: 400, height: 300 };
const above = { turn: 0, tilt: 0 };
/** From below, looking straight up. */
const below = { turn: 0, tilt: Math.PI };
const blue = colorOf("#0000ff");

let renderer: Renderer | undefined;

afterEach(() => {
  renderer?.destroy();
  document.body.replaceChildren();
  expect(gpuProblems()).toEqual([]);
});

/** Draws `shapes` in 3D, from straight above unless told otherwise. */
async function draw(
  shapes: Shapes,
  immersed = false,
  orbit = above,
  seconds = 0,
) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display: block; width: 400px; height: 300px";
  document.body.append(canvas);
  renderer = await Renderer.create(canvas, () => undefined);
  const layer = renderer!.layer();
  layer.set(shapes);
  const camera = cameraOf(frame, poseOf(3, orbit, immersed));
  renderer!.draw(camera, [{ layer, opacity: 1 }], 2, 4, 1, seconds);
  const { data, width } = await pictureOf(canvas);
  return (x: number, y: number) => [
    ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3),
  ];
}

/** A flat square at a height, reaching `half` each way from the middle. */
const square = (height: number, half = 1) =>
  surfaceMesh(
    {
      positions: [
        [-half, -half, height],
        [half, -half, height],
        [half, half, height],
        [-half, half, height],
      ].flat(),
      normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      triangles: new Uint32Array([0, 1, 3, 1, 2, 3]),
    },
    [0, 0, 0],
    2,
    { color: blue, levels: false },
  );

test("every kind of shape is drawn", async () => {
  const shapes = new Shapes();
  shapes.line(
    [
      [-1, 1, 0],
      [1, 1, 0],
    ],
    { color: blue, width: 6 },
  );
  shapes.disc([0, -1, 0], { radius: 10, fill: colorOf("#00ff00") });
  shapes.triangle([-1, -0.5], [1, -0.5], [0, 0.5], colorOf("#ff0000"));
  const at = await draw(shapes);
  expect(at(200, 100)).toEqual([0, 0, 255]);
  expect(at(200, 200)).toEqual([0, 255, 0]);
  expect(at(200, 150)).toEqual([255, 0, 0]);
  // Beside its slanted side.
  expect(at(160, 135)).toEqual([255, 255, 255]);
  expect(at(20, 20)).toEqual([255, 255, 255]);
});

test("a surface hides what's below it, and not what's above", async () => {
  const shapes = new Shapes();
  shapes.meshes.push(square(0));
  shapes.disc([-0.5, 0, 1], { radius: 8, fill: colorOf("#00ff00") });
  shapes.disc([0.5, 0, -1], { radius: 8, fill: colorOf("#ff0000") });
  const at = await draw(shapes);
  expect(at(174, 150)).toEqual([0, 255, 0]);
  const [red, , bluish] = at(226, 150) as [number, number, number];
  expect(bluish).toBeGreaterThan(red + 50);
});

test("a branch has curves where the exponent gives points, however near it is", async () => {
  const lines = async (across: number, seconds: number) => {
    const shapes = new Shapes();
    const branch = surfaceMesh(
      {
        positions: [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0],
        normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
        triangles: new Uint32Array([0, 1, 3, 1, 2, 3]),
      },
      [0, 0, 0],
      2,
      { color: colorOf("#ff0000", 0.1), levels: false },
      // From left to right, so each curve goes straight up the picture.
      [0, across, across, 0],
    );
    shapes.veils.push({ ...branch, numerator: "even" });
    const at = await draw(shapes, false, undefined, seconds);
    const row = (y: number) =>
      Array.from({ length: 70 }, (_, i) => at(165 + i, y)[1]!);
    renderer!.destroy();
    document.body.replaceChildren();
    return [row(133), row(137)] as const;
  };
  for (const across of [2, 0.002]) {
    const [one, other] = await lines(across, 3);
    const dark = one.flatMap((green, i) => (green < 170 ? [i] : []));
    expect(dark.length).toBeGreaterThan(5);
    expect(dark.length).toBeLessThan(50);
    expect(dark.every((i) => other[i]! < 185)).toBe(true);
    // They twinkle.
    const [later] = await lines(across, 6);
    expect(later).not.toEqual(one);
  }
});

test("a solid's sheets only show nearly edge-on", async () => {
  const shapes = new Shapes();
  // Upright, across the picture from left to right.
  const { vertices, indices } = sheet(
    [
      [-1, 0],
      [1, 0],
    ],
    1,
    blue,
  );
  shapes.veils.push({ vertices, indices, color: blue, levels: false });
  const down = await draw(shapes);
  expect([148, 149, 150, 151].some((y) => down(200, y)[0]! < 200)).toBe(true);
  renderer!.destroy();
  document.body.replaceChildren();
  const front = await draw(shapes, false, { turn: 0, tilt: Math.PI / 2 });
  expect(front(200, 150)).toEqual([255, 255, 255]);
});

/** A blue square far above the camera, which is 5.712 below the middle. */
const farOff = (away: number) => {
  const shapes = new Shapes();
  shapes.meshes.push(square(away - 5.712, 40));
  return shapes;
};

test("a surface seen edge-on is as thick as a line", async () => {
  const shapes = new Shapes();
  // With a normal surface's many triangles, which the shader bends.
  const cells = 24;
  const places = Array.from({ length: (cells + 1) ** 2 }, (_, i) => [
    (2 * (i % (cells + 1))) / cells - 1,
    (2 * Math.floor(i / (cells + 1))) / cells - 1,
  ]);
  const triangles = places.flatMap(([x, y], i) =>
    x === 1 || y === 1
      ? []
      : [i, i + 1, i + cells + 1, i + 1, i + cells + 2, i + cells + 1],
  );
  shapes.meshes.push(
    surfaceMesh(
      {
        positions: places.flatMap(([x, y]) => [x!, y!, 0]),
        normals: places.flatMap(() => [0, 0, 1]),
        triangles: new Uint32Array(triangles),
      },
      [0, 0, 0],
      2,
      { color: blue, levels: false },
    ),
  );
  const level = { turn: 0, tilt: Math.PI / 2 };
  const at = await draw(shapes, false, level);
  const isBlue = ([red, , b]: number[]) => b! > red! + 60;
  const thick = Array.from({ length: 21 }, (_, i) => at(200, 140 + i));
  expect(thick.filter(isBlue).length).toBeGreaterThanOrEqual(2);
  expect(thick.filter(isBlue).length).toBeLessThanOrEqual(4);
  // It's only as long as the surface: 50 pixels each way.
  for (let x = 155; x <= 245; x++) {
    expect([149, 150, 151].some((y) => isBlue(at(x, y)))).toBe(true);
  }
  expect(isBlue(at(130, 150))).toBe(false);
});

test("a veil lets what's behind it through, and one that twinkles comes and goes", async () => {
  const shapes = new Shapes();
  const { vertices, indices } = square(0);
  shapes.veils.push({
    vertices,
    indices,
    color: [0, 0, 1, 0.3],
    levels: false,
    numerator: "even",
    twinkle: 1,
  });
  shapes.line(
    [
      [-0.5, 0, -1],
      [0.5, 0, -1],
    ],
    { color: [1, 0, 0, 1], width: 8 },
  );
  const seen = new Set<number>();
  for (let seconds = 0; seconds < 12; seconds++) {
    const at = await draw(shapes, false, undefined, seconds);
    seen.add(at(180, 130)[0]!);
    expect(at(200, 150)[0]!).toBeGreaterThan(150);
    renderer!.destroy();
    document.body.replaceChildren();
  }
  expect(seen.has(255)).toBe(true);
  expect(Math.min(...seen)).toBeLessThan(200);
});

test("immersed, far-off things fade into a gray sky, with no edge", async () => {
  // The fog is all there is from 4800 pixels away: 96 units.
  const faded = (await draw(farOff(95.9), true, below))(210, 140);
  renderer!.destroy();
  document.body.replaceChildren();
  const at = await draw(new Shapes(), true, below);
  const sky = at(210, 140) as [number, number, number];
  for (const [i, value] of faded.entries()) {
    expect(Math.abs(value - sky[i]!)).toBeLessThanOrEqual(2);
  }
  // Gray, and darker overhead than toward the horizon.
  expect(Math.max(...sky) - Math.min(...sky)).toBeLessThanOrEqual(1);
  expect(sky[0]).toBeLessThan(at(2, 2)[0]!);
});

// The camera is 0.714 of 400 pixels above the middle: 5.712 units.
test.each([
  ["all there", 1, 100, 100],
  ["dithered", 0.22, 20, 80],
  ["all gone", 0.08, 0, 0],
])("a surface the camera nears: %s", async (_name, away, least, most) => {
  const shapes = new Shapes();
  shapes.meshes.push(square(5.712 - away));
  const at = await draw(shapes, true);
  // The surface has little red, and what's behind it has a lot.
  const reds = Array.from(
    { length: 100 },
    (_, i) => at(206 + (i % 10), 134 + Math.floor(i / 10))[0]!,
  );
  const there = reds.filter((red) => red < 90).length;
  expect(there).toBeGreaterThanOrEqual(least);
  expect(there).toBeLessThanOrEqual(most);
  // Each pixel is one or the other, and none is a mix.
  expect(reds.filter((red) => red >= 90 && red < 185)).toEqual([]);
});

test("which places on the axes a surface hides", async () => {
  const shapes = new Shapes();
  shapes.meshes.push(square(0));
  await draw(shapes);
  const places: Vec3[] = [
    [0, 0, 1], // above it
    [0, 0, -1], // below it
    [0, 0, 0], // on it
    [2, 0, -1], // below, but beside it
  ];
  const visible = await renderer!.visible(places);
  expect([...visible!]).toEqual([1, 0, 1, 1]);
});

/** A red box from `bottom` to `top`, reaching `half` each way across. */
const box = (
  bottom: number,
  top: number,
  { half = 1, part = "end" as SolidPart } = {},
): Solid => {
  // Each corner's place on each axis is a bit of its number.
  const corners = Array.from({ length: 8 }, (_, i) => [
    i & 1 ? half : -half,
    i & 2 ? half : -half,
    i & 4 ? top : bottom,
  ]);
  return {
    vertices: new Float32Array(
      corners.flatMap(([x, y, z]) => {
        const length = Math.hypot(x!, y!, z!);
        return [x!, y!, z!, x! / length, y! / length, z! / length, 0];
      }),
    ),
    parts: [
      {
        part,
        indices: new Uint32Array(
          [
            [0, 2, 3, 0, 3, 1],
            [4, 5, 7, 4, 7, 6],
            [0, 1, 5, 0, 5, 4],
            [2, 6, 7, 2, 7, 3],
            [0, 4, 6, 0, 6, 2],
            [1, 3, 7, 1, 7, 5],
          ].flat(),
        ),
      },
    ],
    color: colorOf("#ff0000"),
  };
};

/** Clears the page to draw again. */
const again = () => {
  renderer!.destroy();
  document.body.replaceChildren();
};

describe("solids", () => {
  test("tint what's behind them, more the thicker they are", async () => {
    const greens: number[] = [];
    for (const half of [0.1, 0.5, 1]) {
      const shapes = new Shapes();
      shapes.solids.push(box(-half, half));
      const at = await draw(shapes);
      const [r, g, b] = at(210, 140) as [number, number, number];
      expect(r).toBe(255);
      expect(Math.abs(g - b)).toBeLessThanOrEqual(1);
      greens.push(g);
      // Nothing beside it is tinted.
      expect(at(20, 20)).toEqual([255, 255, 255]);
      again();
    }
    const [thin, middling, thick] = greens as [number, number, number];
    expect(thin).toBeLessThan(250);
    expect(middling).toBeLessThan(thin - 20);
    expect(thick).toBeLessThan(middling - 20);
    // However thick, something shows through.
    expect(thick).toBeGreaterThan(100);
  });

  test("two add up to one as thick as both", async () => {
    const shapes = new Shapes();
    shapes.solids.push(box(-1, 0), box(0, 1));
    const two = (await draw(shapes))(210, 140);
    again();
    const whole = new Shapes();
    whole.solids.push(box(-1, 1));
    const one = (await draw(whole))(210, 140);
    for (const [i, value] of two.entries()) {
      expect(Math.abs(value - one[i]!)).toBeLessThanOrEqual(1);
    }
  });

  // The camera is 5.712 above the middle, looking down.
  test("are filled when the camera is inside them", async () => {
    /** The colors down on a surface at 0, from inside a box up to `top`. */
    const seenFrom = async (top: number) => {
      const shapes = new Shapes();
      shapes.meshes.push(square(0, 40));
      shapes.solids.push(box(-2, top, { half: 40 }));
      const at = await draw(shapes, true);
      const seen = [at(210, 140), at(20, 20)].flat();
      again();
      return seen;
    };
    const plain = await seenFrom(-1);
    const inside = await seenFrom(9);
    // It's tinted, all the way across the picture.
    expect(inside[0]).toBeGreaterThan(plain[0]! + 40);
    expect(inside[3]).toBeGreaterThan(plain[3]! + 40);
    // What's behind the camera makes no difference, however much there is, nor
    // does going in through the side.
    for (const top of [90, 5.72, 5.7]) {
      const seen = await seenFrom(top);
      for (const [i, value] of seen.entries()) {
        expect(Math.abs(value - inside[i]!)).toBeLessThanOrEqual(2);
      }
    }
    await draw(new Shapes());
  });

  test("tint what's near less than what's far, from inside", async () => {
    const reds: number[] = [];
    for (const height of [5, 3, 0]) {
      const shapes = new Shapes();
      shapes.meshes.push(square(height, 40));
      shapes.solids.push(box(-60, 60, { half: 60 }));
      reds.push((await draw(shapes, true))(210, 140)[0]!);
      again();
    }
    expect(reds[1]).toBeGreaterThan(reds[0]! + 10);
    expect(reds[2]).toBeGreaterThan(reds[1]! + 10);
    await draw(new Shapes());
  });

  test("tint a disc only by what's in front of it", async () => {
    const shapes = new Shapes();
    shapes.solids.push(box(-0.8, 0.8));
    const green = colorOf("#00ff00");
    shapes.disc([-0.5, 0, 1.2], { radius: 8, fill: green });
    shapes.disc([0, 0, 0], { radius: 8, fill: green });
    shapes.disc([0.5, 0, -1.2], { radius: 8, fill: green });
    const at = await draw(shapes);
    const [before, within, behind] = [172, 200, 224].map((x) => at(x, 150)[0]!);
    expect(before).toBe(0);
    expect(within).toBeGreaterThan(30);
    expect(behind).toBeGreaterThan(within! + 20);
  });

  test("are hidden behind a surface, sides and all", async () => {
    const shapes = new Shapes();
    shapes.meshes.push(square(1.2));
    const plain = (await draw(shapes))(210, 140);
    again();
    shapes.solids.push(box(-1, 1, { half: 0.5, part: "closed" }));
    expect((await draw(shapes))(210, 140)).toEqual(plain);
  });

  test("have sides that show, where they weren't cut off", async () => {
    const seen: number[] = [];
    for (const part of ["end", "open"] as const) {
      const shapes = new Shapes();
      shapes.solids.push(box(-0.05, 0.05, { part }));
      seen.push((await draw(shapes))(210, 140)[1]!);
      again();
    }
    expect(seen[1]).toBeLessThan(seen[0]! - 40);
    await draw(new Shapes());
  });
});
