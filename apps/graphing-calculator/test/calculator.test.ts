import "@bamboo-math/input/dom/defaults.css";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import GraphingCalculator from "../src/components/GraphingCalculator.svelte";
import { gpuProblems } from "./gpu";
import { changed, colored, pictureOf, redIn, type Picture } from "./pictures";

let calculator: ReturnType<typeof mount>;
let graph: HTMLCanvasElement;

beforeEach(async () => {
  document.body.style.margin = "0";
  const target = document.createElement("div");
  target.style.height = "100vh";
  document.body.append(target);
  calculator = mount(GraphingCalculator, { target });
  flushSync();
  graph = target.querySelector("main canvas")!;
  await settled();
});

afterEach(async () => {
  if (document.pointerLockElement) await releaseMouse();
  await unmount(calculator);
  document.body.replaceChildren();
  expect(gpuProblems()).toEqual([]);
});

/** The graph once it has stopped changing, as after the camera moves. */
async function settled(): Promise<Picture> {
  let last = await pictureOf(graph);
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const now = await pictureOf(graph);
    if (changed(last, now) === 0) return now;
    last = now;
  }
}

/** Writes `text` in the first row. */
async function write(text: string) {
  await userEvent.click(document.querySelector("[data-bamboo]")!);
  await userEvent.keyboard(text);
}
/** Clicks a choice's label, since the radio button itself is hidden. */
const choose = (name: string) =>
  userEvent.click(
    page.getByRole("radio", { name, exact: true }).element().closest("label")!,
  );
const hint = () => document.querySelector(".hint")?.textContent ?? "";

/** Lets go of the mouse as Esc does, which tests can't press for real. */
async function releaseMouse() {
  document.exitPointerLock();
  await expect.poll(() => document.pointerLockElement).toBeNull();
}

test("the button on a row removes it", async () => {
  const rows = () => document.querySelectorAll("li.row").length;
  await userEvent.click(page.getByRole("button", { name: "+ Add expression" }));
  await expect.poll(rows).toBe(2);
  const remove = page
    .getByRole("button", { name: "Remove expression" })
    .first();
  // Once it has faded in, since the input could only cover it from then on.
  await userEvent.hover(remove);
  await expect.poll(() => getComputedStyle(remove.element()).opacity).toBe("1");
  await userEvent.click(remove, { timeout: 3000 });
  await expect.poll(rows).toBe(1);
});

describe("a row's color", () => {
  const red = [199, 68, 64]; // #c74440
  const purple = [96, 66, 166]; // #6042a6
  const teal = [0, 128, 128]; // #008080
  const swatch = page.getByRole("button", { name: "Change color" });
  const custom = page.getByLabelText("Custom color");

  test("is picked from its palette, for its graph too", async () => {
    await write("y=x");
    const curve = colored(await settled(), red);
    expect(curve).toBeGreaterThan(500);
    await userEvent.click(swatch);
    await expect
      .element(page.getByRole("radio", { name: "Red" }))
      .toBeChecked();
    await choose("Purple");
    const recolored = await settled();
    expect(colored(recolored, purple)).toBe(curve);
    expect(colored(recolored, red)).toBe(0);
  });

  test("can be any color", async () => {
    await write("y=x");
    const curve = colored(await settled(), red);
    await userEvent.click(swatch);
    await userEvent.fill(custom, "#008080");
    expect(colored(await settled(), teal)).toBe(curve);
    await expect
      .element(page.getByRole("radio", { name: "Red" }))
      .not.toBeChecked();
  });

  test("is picked from the keyboard", async () => {
    await write("y=x");
    (swatch.element() as HTMLElement).focus();
    await userEvent.keyboard("{Enter}{Tab}{ArrowRight}");
    await expect
      .element(page.getByRole("radio", { name: "Blue" }))
      .toBeChecked();
    await userEvent.keyboard("{Escape}");
    await expect.element(custom).not.toBeVisible();
    expect(document.activeElement).toBe(swatch.element());
  });

  test.each([
    ["a region", "y>x", "2D"],
    ["a curve's surface", "y=x", "3D"],
    ["a surface", "z=sinx", "3D"],
    ["a solid", "z>xy", "3D"],
  ])("changes with no moment undrawn: %s", async (_, text, dimension) => {
    await write(text);
    await choose(dimension);
    // Shading is paler than what `redIn` counts.
    const tinted = ({ data }: Picture, strong: number, weak: number) => {
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + strong]! > data[i + weak]! + 15) count++;
      }
      return count;
    };
    const before = tinted(await settled(), 0, 2);
    expect(before).toBeGreaterThan(10_000);
    await userEvent.click(swatch);
    await choose("Blue");
    const now = await pictureOf(graph);
    expect(tinted(now, 0, 2) + tinted(now, 2, 0)).toBeGreaterThan(before / 2);
    const after = await settled();
    expect(tinted(after, 2, 0)).toBeGreaterThan(before / 2);
    expect(tinted(after, 0, 2)).toBeLessThan(before / 20);
  });
});

describe("what's graphed", () => {
  test("a curve in 2D, and the surface it sweeps out in 3D", async () => {
    await write("y=x");
    const curve = redIn(await settled());
    expect(curve).toBeGreaterThan(500);
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(10 * curve);
  });

  test("a curve isn't on the plane too in 3D, and is back in 2D", async () => {
    const red = [199, 68, 64]; // #c74440
    await write("y=x");
    const curve = colored(await settled(), red);
    expect(curve).toBeGreaterThan(500);
    await choose("3D");
    expect(colored(await settled(), red)).toBeLessThan(curve / 20);
    await choose("2D");
    expect(colored(await settled(), red)).toBe(curve);
  });

  test("a lone point in 2D, and the line it sweeps out in 3D", async () => {
    await write("x^2{ArrowRight}+y^2{ArrowRight}=0");
    const dot = redIn(await settled());
    expect(dot).toBeGreaterThan(30);
    expect(dot).toBeLessThan(150);
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(3 * dot);
  });

  test.each([
    ["a lone point", "x^2{ArrowRight}+y^2{ArrowRight}+z^2{ArrowRight}=0", 30],
    ["a lone line", "x^2{ArrowRight}+z^2{ArrowRight}=0", 200],
    [
      "a lone circle",
      "(x^2{ArrowRight}+y^2{ArrowRight}-1)^2{ArrowRight}+z^2{ArrowRight}=0",
      200,
    ],
  ])("%s in 3D", async (_, text, least) => {
    await write(text);
    await choose("3D");
    const red = redIn(await settled());
    expect(red).toBeGreaterThan(least);
    expect(red).toBeLessThan(3000);
  });

  test("a surface, in 3D alone", async () => {
    await write("z=sinx");
    expect(redIn(await settled())).toBe(0);
    await expect
      .element(page.getByText("This needs z. Switch to 3D to graph it."))
      .toBeVisible();
    const warning = page.getByRole("img", { name: "Warning" });
    await expect.element(warning).toBeVisible();
    await choose("3D");
    await expect.element(warning).not.toBeInTheDocument();
    expect(redIn(await settled())).toBeGreaterThan(20_000);
  });

  test.each([
    ["a curve's surface", "y=(-2)^x"],
    ["a solid", "z<(-2)^x"],
  ])("what's only dense twinkles in 3D: %s", async (_, text) => {
    await write(text);
    await choose("3D");
    await expect
      .poll(async () => redIn(await pictureOf(graph)), { timeout: 10_000 })
      .toBeGreaterThan(300);
    const before = await pictureOf(graph);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect(changed(before, await pictureOf(graph))).toBeGreaterThan(0);
  });

  test.each([
    ["a dome that ends on its rim", "z=sqrt9-x^2{ArrowRight}-y^2"],
    ["a pole", "z=1/(x-y)"],
  ])("a surface that stops or breaks: %s", async (_, text) => {
    await write(text);
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(5000);
    await choose("Immersive");
    await expect.poll(() => document.pointerLockElement).toBe(graph);
    expect(redIn(await settled())).toBeGreaterThan(5000);
  });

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

  test("a region is a solid in 3D, and is back in 2D", async () => {
    await write("y>x");
    const region = redIn(await settled());
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(20_000);
    await choose("2D");
    expect(redIn(await settled())).toBe(region);
  });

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

describe("a snow globe", () => {
  beforeEach(async () => {
    await write("z=sinx");
    await choose("3D");
  });

  test("dragging turns it, and keys do nothing", async () => {
    // The first key pressed shows a ring around what has the focus.
    await userEvent.keyboard("x");
    const before = await settled();
    await userEvent.keyboard("{w>}{/w}");
    expect(changed(before, await settled())).toBe(0);
    await userEvent.dragAndDrop(graph, graph, {
      sourcePosition: { x: 300, y: 300 },
      targetPosition: { x: 400, y: 330 },
    });
    expect(changed(before, await settled())).toBeGreaterThan(5000);
  });
});

describe("immersive", () => {
  beforeEach(async () => {
    await write("z=sinx");
    await choose("3D");
    await settled();
    await choose("Immersive");
    await expect.poll(() => document.pointerLockElement).toBe(graph);
    await settled();
  });

  test("the mouse is captured, and keys fly", async () => {
    expect(hint()).toContain("to release the mouse");
    const before = await settled();
    await userEvent.keyboard("{w>}{/w}");
    expect(changed(before, await settled())).toBeGreaterThan(1000);
  });

  test.each(["w", "a", "s", "d", " ", "Shift"])(
    "a double tap goes faster: %s",
    async (key) => {
      // How far the camera goes, by what the GPU is told each frame: how far
      // past the grid's lines it is in x and y, the grid's step, and its height.
      let last: number[] | undefined;
      let gone = 0;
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
      };
      const hold = async () => {
        gone = 0;
        await userEvent.keyboard(`{${key}>}`);
        await new Promise((resolve) => setTimeout(resolve, 400));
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

  test("letting go of the mouse stops everything but stays", async () => {
    await releaseMouse();
    const before = await settled();
    expect(hint()).toContain("Click the graph to look around and fly.");
    await expect
      .element(page.getByRole("radio", { name: "Immersive" }))
      .toBeChecked();
    for (const name of ["Zoom in", "Zoom out", "Reset view"]) {
      await expect.element(page.getByRole("button", { name })).toBeDisabled();
    }
    await userEvent.keyboard("{w>}{/w}");
    await userEvent.hover(graph, { position: { x: 100, y: 100 } });
    graph.dispatchEvent(
      new WheelEvent("wheel", { deltaY: -300, bubbles: true }),
    );
    expect(changed(before, await settled())).toBe(0);
  });

  test("leaving for the snow globe turns the controls back on", async () => {
    await releaseMouse();
    await choose("Snow globe");
    await settled();
    expect(hint()).toBe("");
    await expect
      .element(page.getByRole("button", { name: "Zoom in" }))
      .toBeEnabled();
  });
});

describe("the list of expressions", () => {
  const list = () => document.querySelector<HTMLElement>("#expressions")!;
  const edge = page.getByRole("separator", { name: "Resize expressions" });

  test("closes and opens again, with its rows kept", async () => {
    await write("y=x");
    const width = graph.offsetWidth;
    await userEvent.click(
      page.getByRole("button", { name: "Hide expressions" }),
    );
    await expect.poll(() => graph.offsetWidth).toBeGreaterThan(width + 200);
    expect(redIn(await settled())).toBeGreaterThan(500);
    await userEvent.click(
      page.getByRole("button", { name: "Show expressions" }),
    );
    await expect.poll(() => graph.offsetWidth).toBe(width);
    expect(redIn(await settled())).toBeGreaterThan(500);
    expect(list().querySelector("[data-bamboo]")!.textContent).toContain("=");
  });

  test("resizes from the keyboard, within limits", async () => {
    await expect.poll(() => list().offsetWidth).toBe(352);
    (edge.element() as HTMLElement).focus();
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(() => list().offsetWidth).toBe(368);
    await userEvent.keyboard("{Home}{ArrowLeft}");
    await expect.poll(() => list().offsetWidth).toBe(220);
    // 65% of 1000 pixels.
    await userEvent.keyboard("{End}{ArrowRight}");
    await expect.poll(() => list().offsetWidth).toBe(650);
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => list().offsetWidth).toBe(0);
  });
});
