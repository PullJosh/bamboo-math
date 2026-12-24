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

  test("a surface, in 3D alone", async () => {
    await write("z=sinx");
    expect(redIn(await settled())).toBe(0);
    await expect
      .element(page.getByText("This needs z. Switch to 3D to graph it."))
      .toBeVisible();
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(20_000);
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
