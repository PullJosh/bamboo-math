import { afterEach, describe, expect, test } from "vitest";
import { defaults, type PluginList } from "../index.js";
import { bead, subsup, type Bead } from "@bamboo-math/strands";
import { chars } from "../fixtures/index.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import "./defaults.css";

// The `names` plugin's styler (ADR 0035): `data-bamboo-name` on every symbol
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

/** Each root bead's `data-bamboo-name`, or null where it has none. */
const names = (element: Element) =>
  [...element.querySelectorAll("[data-root] > [data-bead]")].map((drawn) =>
    drawn.getAttribute("data-bamboo-name"),
  );

describe("names", () => {
  test.each<[string, Bead[], (string | null)[]]>([
    [
      "tags every symbol and every function name with its name",
      chars("f(x)+siny"),
      ["f", null, "x", null, null, "sin", "sin", "sin", "y"],
    ],
    [
      "tags a symbol with a subscript with its full name",
      [...chars("v"), bead(subsup, {}, { sub: chars("max") })],
      ["v_max", "v_max"],
    ],
    ["doesn't tag brackets around a name", chars("(x)"), [null, "x", null]],
  ])("%s", (_name, value, expected) => {
    const { element } = mount(value);
    expect(names(element)).toEqual(expected);
  });

  test("doesn't tag a subscript with names of its own", () => {
    const { element } = mount([
      ...chars("v"),
      bead(subsup, {}, { sub: chars("max") }),
    ]);
    // Only the root's two beads: `v`, and the script bead.
    expect(element.querySelectorAll("[data-bamboo-name]")).toHaveLength(2);
  });

  test("an app's stylesheet colors a name with no other setup", () => {
    const style = document.createElement("style");
    style.textContent = `[data-bamboo-name="g"] { color: rgb(0, 128, 0); }`;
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
    expect(element.querySelectorAll("[data-bamboo-name]")).toHaveLength(0);
  });
});
