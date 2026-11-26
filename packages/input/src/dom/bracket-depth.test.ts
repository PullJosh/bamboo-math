import { afterEach, describe, expect, test } from "vitest";
import {
  bead,
  defaults,
  fraction,
  type Bead,
  type PluginList,
} from "../index.js";
import { chars } from "../fixtures/index.js";
import { createInput, type CreateInputOptions } from "./index.js";
import "./defaults.css";

// The `bracketDepth` plugin's styler (ADR 0035): `data-math-depth` on
// brackets, for rainbow brackets. It's in `defaults()`, turned off.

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

const turnedOn = { plugins: [defaults({ bracketDepth: true })] };

/** The `data-math-depth` of each bead in a strand, or null where it has none. */
const depths = (strand: Element) =>
  [...strand.querySelectorAll(":scope > [data-bead]")].map((drawn) =>
    drawn.getAttribute("data-math-depth"),
  );

const root = (element: Element) => element.querySelector("[data-root]")!;

describe("bracketDepth", () => {
  test("counts depth from 1 at the outermost pair", () => {
    const { element } = mount(chars("((a)+(b))"), turnedOn);
    expect(depths(root(element))).toEqual([
      "1",
      "2",
      null,
      "2",
      null,
      "2",
      null,
      "2",
      "1",
    ]);
  });

  test("counts each pair around one node", () => {
    const { element } = mount(chars("((x))"), turnedOn);
    expect(depths(root(element))).toEqual(["1", "2", null, "2", "1"]);
  });

  test("brackets in a slot count depth within the contents as a whole", () => {
    const { element } = mount(
      [
        ...chars("("),
        bead(
          fraction,
          {},
          { numerator: chars("(a)+b"), denominator: chars("c") },
        ),
        ...chars(")"),
      ],
      turnedOn,
    );
    expect(depths(root(element))).toEqual(["1", null, "1"]);
    const numerator = element.querySelector("[data-slot='numerator']")!;
    expect(depths(numerator)).toEqual(["2", null, "2", null, null]);
  });

  test("brackets in a slot outside any brackets start at depth 1", () => {
    const { element } = mount(
      [
        bead(
          fraction,
          {},
          { numerator: chars("(a)"), denominator: chars("c") },
        ),
      ],
      turnedOn,
    );
    const numerator = element.querySelector("[data-slot='numerator']")!;
    expect(depths(numerator)).toEqual(["1", null, "1"]);
  });

  test("defaults() as it ships tags no depth", () => {
    const { element } = mount(chars("((a)+(b))"));
    expect(element.querySelectorAll("[data-math-depth]")).toHaveLength(0);
  });

  test("its stylesheet colors depths", () => {
    const { element } = mount(chars("((a))"), turnedOn);
    const [outer, inner] = element.querySelectorAll(
      "[data-root] > [data-bead]",
    );
    expect(getComputedStyle(outer!).color).not.toBe(
      getComputedStyle(inner!).color,
    );
  });
});
