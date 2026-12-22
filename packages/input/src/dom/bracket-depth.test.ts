import { afterEach, describe, expect, test } from "vitest";
import { defaults, type PluginList } from "../index.js";
import { bead, fraction, type Bead } from "@bamboo-math/strands";
import { chars } from "../fixtures/index.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import "./defaults.css";

// The `bracketDepth` plugin's styler (ADR 0035): `data-bamboo-depth` on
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

/** The `data-bamboo-depth` of each bead in a strand, or null where it has none. */
const depths = (strand: Element) =>
  [...strand.querySelectorAll("[data-bead]")]
    // A grown pair of brackets has an element of its own in the strand's.
    .filter(
      (b) => b.parentElement!.closest("[data-slot], [data-root]") === strand,
    )
    .map((drawn) => drawn.getAttribute("data-bamboo-depth"));

const root = (element: Element) => element.querySelector("[data-root]")!;

describe("bracketDepth", () => {
  /** A fraction bead of `numerator` over `c`. */
  const fractionOf = (numerator: string) =>
    bead(
      fraction,
      {},
      { numerator: chars(numerator), denominator: chars("c") },
    );

  test.each<[string, Bead[], (string | null)[]]>([
    [
      "counts depth from 1 at the outermost pair",
      chars("((a)+(b))"),
      ["1", "2", null, "2", null, "2", null, "2", "1"],
    ],
    [
      "counts each pair around one node",
      chars("((x))"),
      ["1", "2", null, "2", "1"],
    ],
    [
      "counts brackets that are part of what they mean",
      chars("(sin(|x|))"),
      ["1", null, null, null, "2", "3", null, "3", "2", "1"],
    ],
    [
      "counts brackets around something unfinished",
      chars("((1+))"),
      ["1", "2", null, null, "2", "1"],
    ],
    [
      "counts brackets around a bead with slots",
      [...chars("("), fractionOf("(a)+b"), ...chars(")")],
      ["1", null, "1"],
    ],
  ])("%s", (_name, value, expected) => {
    const { element } = mount(value, turnedOn);
    expect(depths(root(element))).toEqual(expected);
  });

  test.each<[string, Bead[], (string | null)[]]>([
    [
      "brackets in a slot count depth within the contents as a whole",
      [...chars("("), fractionOf("(a)+b"), ...chars(")")],
      ["2", null, "2", null, null],
    ],
    [
      "brackets in a slot outside any brackets start at depth 1",
      [fractionOf("(a)")],
      ["1", null, "1"],
    ],
  ])("%s", (_name, value, expected) => {
    const { element } = mount(value, turnedOn);
    const numerator = element.querySelector("[data-slot='numerator']")!;
    expect(depths(numerator)).toEqual(expected);
  });

  test("defaults() as it ships tags no depth", () => {
    const { element } = mount(chars("((a)+(b))"));
    expect(element.querySelectorAll("[data-bamboo-depth]")).toHaveLength(0);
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
