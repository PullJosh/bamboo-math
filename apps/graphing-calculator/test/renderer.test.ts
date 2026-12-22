import { afterEach, expect, test } from "vitest";
import {
  cameraOf,
  poseOf,
  type Frame,
  type Vec3,
} from "../src/components/scene/camera";
import { Renderer } from "../src/components/scene/renderer";
import { colorOf, heightField, Shapes } from "../src/components/scene/shapes";
import { gpuProblems } from "./gpu";
import { pictureOf } from "./pictures";

const frame: Frame = { x: 0, y: 0, z: 0, scale: 50, width: 400, height: 300 };
const above = { turn: 0, tilt: 0 };
const blue = colorOf("#0000ff");

let renderer: Renderer | undefined;

afterEach(() => {
  renderer?.destroy();
  document.body.replaceChildren();
  expect(gpuProblems()).toEqual([]);
});

/** Draws `shapes` in 3D from straight above. */
async function draw(shapes: Shapes, immersed = false) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display: block; width: 400px; height: 300px";
  document.body.append(canvas);
  renderer = await Renderer.create(canvas, () => undefined);
  const layer = renderer!.layer();
  layer.set(shapes);
  const camera = cameraOf(frame, poseOf(3, above, immersed));
  renderer!.draw(camera, [{ layer, opacity: 1 }], 2, 4, 1);
  const { data, width } = await pictureOf(canvas);
  return (x: number, y: number) => [
    ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3),
  ];
}

/** A flat square 2 units each way, at a height. */
const square = (height: number) =>
  heightField(Array<number>(9).fill(height), 3, 1, 2, {
    color: blue,
    levels: false,
  });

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

test("immersed, there's a sky", async () => {
  const [red, , bluish] = (await draw(new Shapes(), true))(10, 10) as [
    number,
    number,
    number,
  ];
  expect(red).toBeLessThan(250);
  expect(bluish).toBeGreaterThan(red);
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
