import { describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { choose, graph, settled, shorten, write } from "./calculator";
import { changed, colored, pictureOf, redIn } from "./pictures";

describe("what's graphed", () => {
  test("a curve in 2D, and the surface it sweeps out in 3D", async () => {
    await write("y=x");
    const curve = redIn(await settled());
    expect(curve).toBeGreaterThan(500);
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(10 * curve);
  });

  test("an equation that can't be solved, in 2D and 3D", async () => {
    await write("x^3{ArrowRight}+y^3{ArrowRight}=3xy");
    const curve = redIn(await settled());
    expect(curve).toBeGreaterThan(500);
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(10 * curve);
  });

  test.each([
    ["solved", "y=x^3"],
    ["that can't be solved", "x^3{ArrowRight}+y^3{ArrowRight}=3xy"],
  ])("clicking a key point shows and hides it: a curve %s", async (_, text) => {
    await write(text);
    await settled();
    // Each crosses the axes at the origin, in the middle of the graph.
    const middle = {
      x: graph.clientWidth / 2,
      y: graph.clientHeight / 2,
    };
    const label = () => document.querySelector("main .label");
    expect(label()).toBeNull();
    await userEvent.click(graph, { position: middle });
    await expect.poll(label).not.toBeNull();
    await userEvent.click(graph, { position: middle });
    await expect.poll(label).toBeNull();
  });

  test("key points too crowded to tell apart aren't marked", async () => {
    // It crosses the origin among waves a few pixels wide, and is calm farther
    // out, so it has few enough key points for the rest to be marked.
    await write("y=sin(12arctan(3x))");
    expect(redIn(await settled())).toBeGreaterThan(500);
    expect(document.querySelector(".warning")).toBeNull();
    const middle = { x: graph.clientWidth / 2, y: graph.clientHeight / 2 };
    await userEvent.click(graph, { position: middle });
    await settled();
    expect(document.querySelector("main .label")).toBeNull();
  });

  test("an equation with z that can't be solved, in 3D", async () => {
    await write("sin(xyz)=z");
    await choose("3D");
    expect(redIn(await settled())).toBeGreaterThan(20_000);
    await choose("Immersive");
    await expect.poll(() => document.pointerLockElement).toBe(graph);
    expect(redIn(await settled())).toBeGreaterThan(5000);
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
    // The scene never stops drawing, so each picture is slow to take in CI.
  ])(
    "what's only dense twinkles in 3D: %s",
    { timeout: 150_000 },
    async (_, text) => {
      await shorten();
      await write(text);
      await choose("3D");
      await expect
        .poll(async () => redIn(await pictureOf(graph)), { timeout: 40_000 })
        .toBeGreaterThan(300);
      const before = await pictureOf(graph);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      expect(changed(before, await pictureOf(graph))).toBeGreaterThan(0);
    },
  );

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
});
