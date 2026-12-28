import { describe, expect, test } from "vitest";
import { page } from "vitest/browser";
import { choose, graph, settled, write } from "./calculator";
import { redIn } from "./pictures";

describe("what's graphed, filled in", () => {
  test("an inequality with z is a solid, in 3D alone", async () => {
    await write("z>xy");
    expect(redIn(await settled())).toBe(0);
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(20_000);
  });

  test("an inequality that can't be solved is shaded", async () => {
    await write("sinxy>0");
    const { data, width, height } = await settled();
    // Shading is paler than what `redIn` counts.
    let shaded = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i]! > data[i + 1]! + 20) shaded++;
    }
    // It holds on about half of the plane.
    expect(shaded).toBeGreaterThan(0.35 * width * height);
    expect(shaded).toBeLessThan(0.65 * width * height);
  });

  test("a curve with waves too close to see is a wave as tall as they are", async () => {
    await write("y=cos(10000x)");
    const { data, width, height } = await settled();
    const heights = Array.from({ length: width }, (_, x) => {
      let count = 0;
      for (let y = 0; y < height; y++) {
        const o = 4 * (y * width + x);
        if (data[o]! > data[o + 1]! + 40) count++;
      }
      return count;
    });
    const tallest = Math.max(...heights);
    expect(tallest).toBeGreaterThan(50);
    expect(tallest).toBeLessThan(0.5 * height);
    // Only slivers near the ends of the waves are left out of any column,
    // and what the numbers on the axis cover.
    expect(Math.min(...heights)).toBeGreaterThan(0.6 * tallest);
    expect(new Set(heights).size).toBeGreaterThan(2);
  });

  test("an equation with lines too close to see fills where they go", async () => {
    await write("sin(1000xy)=cos(1000x)");
    const { data } = await settled();
    let count = 0;
    for (let o = 0; o < data.length; o += 4) {
      if (data[o]! > data[o + 1]! + 40) count++;
    }
    expect(count / (data.length / 4)).toBeGreaterThan(0.9);
  });

  // x − y is the same going up and to the right, and x + y down and to the right.
  test.each([
    ["x+y=2sin(1000(x-y))", "up"],
    ["x-y=2sin(1000(x+y))", "down"],
    ["x+y<2sin(1000(x-y))", "up"],
  ])(
    "lines too close to see are drawn the way they go: %s",
    async (input, way) => {
      await write(input);
      const { data, width, height } = await settled();
      const isRed = (x: number, y: number) => {
        const o = 4 * (y * width + x);
        return data[o]! > data[o + 1]! + 120;
      };
      // How often it changes between a pixel and the next, each way.
      let [up, down] = [0, 0];
      for (let x = 1; x < width - 1; x++) {
        for (let y = 1; y < height - 1; y++) {
          if (isRed(x, y) !== isRed(x + 1, y - 1)) up++;
          if (isRed(x, y) !== isRed(x + 1, y + 1)) down++;
        }
      }
      const [along, across] = way === "up" ? [up, down] : [down, up];
      expect(across).toBeGreaterThan(2 * along);
    },
  );

  test("a region is a solid in 3D, and is back in 2D", async () => {
    await write("y>x");
    const region = redIn(await settled());
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(20_000);
    await choose("2D");
    expect(redIn(await settled())).toBe(region);
  });

  test.each([
    ["a slab", "z=sin(1000xy)"],
    ["everything", "sin(1000xyz)=0"],
  ])(
    "a surface with waves too fast to see fills all it goes through: %s",
    async (_, equation) => {
      await choose("3D");
      await write(equation);
      const picture = await settled();
      expect(redIn(picture)).toBeGreaterThan(50_000);
      expect(document.body.textContent).not.toContain(
        "None of this is in view.",
      );
    },
  );

  test("from inside a solid, everything is tinted", async () => {
    await write("z>-50");
    await choose("3D");
    await settled();
    await choose("Immersive");
    await expect.poll(() => document.pointerLockElement).toBe(graph);
    const inside = await settled();
    // All but the labels and lines in front, and the controls.
    const pixels = inside.width * inside.height;
    expect(redIn(inside)).toBeGreaterThan(0.8 * pixels);
  });

  test("an integral's area is along its variable's axis", async () => {
    await write("int_0{ArrowRight}^4{ArrowRight}ydy");
    const { data, width, height } = await settled();
    // The shading's pixels on each side of the line y = x, right of the y axis.
    const shaded = { above: 0, below: 0 };
    for (let y = 0; y < height; y++) {
      for (let x = Math.ceil(width / 2); x < width; x++) {
        const o = 4 * (y * width + x);
        if (data[o]! <= data[o + 1]! + 20) continue;
        const above = height / 2 - y - (x - width / 2);
        // The line itself is on neither.
        if (Math.abs(above) > 5) shaded[above > 0 ? "above" : "below"]++;
      }
    }
    expect(shaded.above).toBeGreaterThan(5000);
    expect(shaded.below).toBe(0);
  });

  test("a double integral is an area in 2D and a volume in 3D", async () => {
    await write(
      "int_0{ArrowRight}^2{ArrowRight}int_0{ArrowRight}^2{ArrowRight}(x+y)dydx",
    );
    await expect.element(page.getByText("= 8")).toBeVisible();
    expect(document.querySelector(".warning")).toBeNull();
    expect(redIn(await settled())).toBeGreaterThan(1000);
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(10_000);
  });

  test("an inequality on the number line", async () => {
    await write("x>2");
    await choose("1D");
    const line = await settled();
    const right = { ...line, data: line.data.slice(line.data.length / 2) };
    expect(redIn(line)).toBeGreaterThan(300);
    expect(redIn(right)).toBeGreaterThan(0);
  });
});
