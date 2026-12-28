// The whole calculator on the page, for the tests of it. Importing this puts a
// new one there before each test, and takes it away after. The tests are in
// several files so that they run at the same time, since each is slow.
import "@bamboo-math/input/dom/defaults.css";
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, expect } from "vitest";
import { page, userEvent } from "vitest/browser";
import { idle } from "./pending";
import GraphingCalculator from "../src/components/GraphingCalculator.svelte";
import { gpuProblems } from "./gpu";
import { pictureOf, type Picture } from "./pictures";

let calculator: ReturnType<typeof mount>;
/** The canvas of the calculator on the page now. */
export let graph: HTMLCanvasElement;

beforeEach(async () => {
  await page.viewport(1000, 700);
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
export async function settled(): Promise<Picture> {
  await idle();
  return pictureOf(graph);
}

/**
 * Makes the page shorter for the rest of a test, which draws it that much
 * faster: for a test that draws a lot, or for long.
 */
export const shorten = () => page.viewport(1000, 250);

/** Writes `text` in the first row. */
export async function write(text: string) {
  await userEvent.click(document.querySelector("[data-bamboo]")!);
  await userEvent.keyboard(text);
}
/** Clicks a choice's label, since the radio button itself is hidden. */
export const choose = (name: string) =>
  userEvent.click(
    page.getByRole("radio", { name, exact: true }).element().closest("label")!,
  );
export const hint = () => document.querySelector(".hint")?.textContent ?? "";

/** Lets go of the mouse as Esc does, which tests can't press for real. */
export async function releaseMouse() {
  document.exitPointerLock();
  await expect.poll(() => document.pointerLockElement).toBeNull();
}
