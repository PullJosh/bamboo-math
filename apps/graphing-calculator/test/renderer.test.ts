import { afterEach, expect, test } from "vitest";
import {
  cameraOf,
  poseOf,
  type Frame,
  type Vec3,
} from "../src/components/scene/camera";
import { Renderer } from "../src/components/scene/renderer";
import { colorOf, Shapes, surfaceMesh } from "../src/components/scene/shapes";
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
async function draw(shapes: Shapes, immersed = false, orbit = above) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display: block; width: 400px; height: 300px";
  document.body.append(canvas);
  renderer = await Renderer.create(canvas, () => undefined);
  const layer = renderer!.layer();
  layer.set(shapes);
  const camera = cameraOf(frame, poseOf(3, orbit, immersed));
  renderer!.draw(camera, [{ layer, opacity: 1 }], 2, 4, 1);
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
  shapes.rectangle(-1, -0.5, 1, 0.5, colorOf("#ff0000"));
  const at = await draw(shapes);
  expect(at(200, 100)).toEqual([0, 0, 255]);
  expect(at(200, 200)).toEqual([0, 255, 0]);
  expect(at(200, 150)).toEqual([255, 0, 0]);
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

/** A blue square far above the camera, which is 5.712 below the middle. */
const farOff = (away: number) => {
  const shapes = new Shapes();
  shapes.meshes.push(square(away - 5.712, 40));
  return shapes;
};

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
