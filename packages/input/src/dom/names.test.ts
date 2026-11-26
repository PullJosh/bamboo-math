import { afterEach, describe, expect, test } from "vitest";
import {
  bead,
  defaults,
  subsup,
  type Bead,
  type PluginList,
} from "../index.js";
import { chars } from "../fixtures/index.js";
import { createInput, type CreateInputOptions } from "./index.js";
import "./defaults.css";

// The `names` plugin's styler (ADR 0035): `data-math-name` on every symbol
// and every function name, as a hook for an app's own CSS.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function mount(
  value: Bead[],
  options: Partial<CreateInputOptions<PluginList>> = {},
) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, { value, ...options });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input };
}

/** Each root bead's `data-math-name`, or null where it has none. */
const names = (element: Element) =>
  [...element.querySelectorAll("[data-root] > [data-bead]")].map((drawn) =>
    drawn.getAttribute("data-math-name"),
  );

describe("names", () => {
  test("tags every symbol and every function name with its name", () => {
    const { element } = mount(chars("f(x)+siny"));
    expect(names(element)).toEqual([
      "f",
      null,
      "x",
      null,
      null,
      "sin",
      "sin",
      "sin",
      "y",
    ]);
  });

  test("tags a symbol with a subscript with its full name", () => {
    const { element } = mount([
      ...chars("v"),
      bead(subsup, {}, { sub: chars("max") }),
    ]);
    expect(names(element)).toEqual(["v_max", "v_max"]);
    // The subscript is part of the name, not names of its own.
    expect(element.querySelectorAll("[data-math-name]")).toHaveLength(2);
  });

  test("an app's stylesheet colors a name with no other setup", () => {
    const style = document.createElement("style");
    style.textContent = `[data-math-name="g"] { color: rgb(0, 128, 0); }`;
    document.head.append(style);
    cleanups.push(() => style.remove());
    const { element } = mount(chars("g+h"));
    const [g, , h] = element.querySelectorAll("[data-root] > [data-bead]");
    expect(getComputedStyle(g!).color).toBe("rgb(0, 128, 0)");
    expect(getComputedStyle(h!).color).not.toBe("rgb(0, 128, 0)");
  });

  test("turning names off through defaults() removes the tags", () => {
    const { element } = mount(chars("f(x)+siny"), {
      plugins: [defaults({ names: false })],
    });
    expect(element.querySelectorAll("[data-math-name]")).toHaveLength(0);
  });
});
