import { afterEach, expect, test } from "vitest";
import { cdp } from "vitest/browser";
import { flushSync, mount, unmount } from "svelte";
import { appearance } from "../src/components/appearance.svelte";
import ThemeToggle from "../src/components/ThemeToggle.svelte";
import { choose, settled, write } from "./calculator";
import { colored } from "./pictures";

/** Sets whether the system is light or dark. */
const system = (value: "light" | "dark") =>
  cdp().send("Emulation.setEmulatedMedia", {
    features: [
      { name: "prefers-color-scheme", value },
      // So the camera is there at once.
      { name: "prefers-reduced-motion", value: "reduce" },
    ],
  });

afterEach(async () => {
  appearance.choice = "system";
  await cdp().send("Emulation.setEmulatedMedia", { features: [] });
});

const white = [255, 255, 255];
const paper = [18, 18, 18];
const red = [199, 68, 64];
const lightRed = [232, 101, 95];

test("the graph and its rows change with the system, and back", async () => {
  await system("light");
  await write("y=x");
  const before = await settled();
  expect(colored(before, white)).toBeGreaterThan(100_000);
  expect(colored(before, red)).toBeGreaterThan(100);

  await system("dark");
  const dark = await settled();
  expect(colored(dark, white)).toBe(0);
  expect(colored(dark, paper)).toBeGreaterThan(100_000);
  expect(colored(dark, lightRed)).toBeGreaterThan(100);
  expect(colored(dark, red)).toBe(0);

  await system("light");
  const after = await settled();
  expect(colored(after, paper)).toBe(0);
  expect(colored(after, red)).toBe(colored(before, red));
});

test("space is dark too", async () => {
  await system("dark");
  await write("x^2");
  await choose("3D");
  const picture = await settled();
  // The axes' names are white.
  expect(colored(picture, white)).toBeLessThan(200);
  expect(colored(picture, paper)).toBeGreaterThan(100_000);
});

test("a theme that's chosen is kept, whatever the system is", async () => {
  await system("light");
  const target = document.createElement("div");
  document.body.prepend(target);
  const toggle = mount(ThemeToggle, { target });
  flushSync();
  const scheme = () => getComputedStyle(document.documentElement).colorScheme;
  const isPaper = async () => colored(await settled(), paper) > 100_000;
  expect(appearance.choice).toBe("system");

  await choose("Dark");
  expect(scheme()).toBe("dark");
  expect(localStorage.getItem("theme")).toBe("dark");
  expect(await isPaper()).toBe(true);

  await choose("Light");
  await system("dark");
  expect(scheme()).toBe("light");
  expect(await isPaper()).toBe(false);

  await choose("System");
  expect(localStorage.getItem("theme")).toBeNull();
  expect(await isPaper()).toBe(true);
  await unmount(toggle);
});
