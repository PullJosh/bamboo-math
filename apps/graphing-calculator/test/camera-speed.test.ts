import { beforeEach, expect, test } from "vitest";
import { userEvent } from "vitest/browser";
import { choose, graph, settled, shorten, write } from "./calculator";

beforeEach(async () => {
  await shorten();
  await write("z=sinx");
  await choose("3D");
  await settled();
  await choose("Immersive");
  await expect.poll(() => document.pointerLockElement).toBe(graph);
  await settled();
});

// One key along the plane and one off it, since they all share the code for
// this. That each key flies is tested in camera.test.ts.
test.each(["w", " "])(
  "immersive, a double tap goes faster: %s",
  async (key) => {
    // How far the camera goes, by what the GPU is told each frame: how far
    // past the grid's lines it is in x and y, the grid's step, and its height.
    let last: number[] | undefined;
    let gone = 0;
    // For how long, as the camera counts it: a frame is at most 50 ms, so slow
    // frames, as on a busy computer, make it fly slower.
    let flown = 0;
    let drawnAt = 0;
    const writeBuffer = GPUQueue.prototype.writeBuffer;
    GPUQueue.prototype.writeBuffer = function (...args) {
      writeBuffer.apply(this, args);
      const data = args[2];
      if (!(data instanceof Float32Array) || data.length !== 52) return;
      const step = data[27]!;
      const at = [data[24]!, data[25]!, data[40]!].map((v) => v / step);
      const moved = at.map((past, i) => past - (last?.[i] ?? past));
      gone += Math.hypot(
        ...moved.map((by, i) => (i < 2 ? by - Math.round(by) : by)),
      );
      last = at;
      const now = performance.now();
      flown += Math.min(now - drawnAt, 50);
      drawnAt = now;
    };
    const hold = async () => {
      gone = flown = 0;
      drawnAt = performance.now();
      await userEvent.keyboard(`{${key}>}`);
      while (flown < 400) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      const far = gone;
      await userEvent.keyboard(`{/${key}}`);
      await settled();
      return far;
    };
    try {
      const slow = await hold();
      await userEvent.keyboard(`{${key}>}{/${key}}`);
      expect(await hold()).toBeGreaterThan(2 * slow);
      // Only until it's let go.
      expect(await hold()).toBeLessThan(2 * slow);
    } finally {
      GPUQueue.prototype.writeBuffer = writeBuffer;
    }
  },
);
