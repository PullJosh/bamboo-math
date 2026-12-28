import { describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import { choose, graph, settled, write } from "./calculator";
import { colored, pictureOf, redIn, type Picture } from "./pictures";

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
