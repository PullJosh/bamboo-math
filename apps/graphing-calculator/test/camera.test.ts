import { beforeEach, describe, expect, test } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  choose,
  graph,
  hint,
  releaseMouse,
  settled,
  shorten,
  write,
} from "./calculator";
import { changed } from "./pictures";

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
    await shorten();
    await write("z=sinx");
    await choose("3D");
    await settled();
    await choose("Immersive");
    await expect.poll(() => document.pointerLockElement).toBe(graph);
    await settled();
  });

  test("the mouse is captured, and keys fly", async () => {
    expect(hint()).toContain("to release the mouse");
    let before = await settled();
    for (const key of ["w", "a", "s", "d", " ", "Shift"]) {
      await userEvent.keyboard(`{${key}>}{/${key}}`);
      const after = await settled();
      expect(changed(before, after), key).toBeGreaterThan(1000);
      before = after;
    }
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
