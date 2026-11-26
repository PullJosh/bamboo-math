import { afterEach, describe, expect, test } from "vitest";
import { defaultFunctions } from "@math-libraries/structs";
import { bindersGrammar } from "@math-libraries/strands/fixtures";
import {
  bead,
  defaultGrammar,
  defaults,
  limitBead,
  subsupBead,
  type Bead,
  type PluginList,
} from "../index.js";
import { chars } from "../fixtures/index.js";
import { createInput, type CreateInputOptions } from "./index.js";
import "./defaults.css";

// The `parameters` plugin in `defaults()` (ADR 0035): every symbol a binder
// binds is tagged `data-math-param` with its index among the binder's bound
// symbols. Only the parameter colors stylesheet colors them.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** `f` as a function, so `f(x, y)` is a call. */
const structsContext = {
  functions: [...defaultFunctions, { name: "f", parenthesesRequired: true }],
};

function mount(
  value: Bead[],
  options: Partial<CreateInputOptions<PluginList>> = {},
) {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, { value, structsContext, ...options });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return element;
}

/** The elements of the root strand's beads. */
const beads = (element: Element) => [
  ...element.querySelectorAll("[data-root] > [data-bead]"),
];

/** Each root bead's `data-math-param`, or null where it has none. */
const params = (element: Element) =>
  beads(element).map((b) => b.getAttribute("data-math-param"));

const squared = () => bead(subsupBead, {}, { sup: chars("2"), sub: null });

/** `f(x, y) = x² + y²`. */
const definition = () => [
  ...chars("f(x,y)="),
  ...chars("x"),
  squared(),
  ...chars("+y"),
  squared(),
];

/**
 * Links the package's stylesheet `file`, a path from `dom/`, and waits for it
 * to load.
 */
async function link(file: string) {
  const element = document.createElement("link");
  element.rel = "stylesheet";
  element.href = new URL(file, import.meta.url).href;
  document.head.append(element);
  cleanups.push(() => element.remove());
  await new Promise((resolve, reject) => {
    element.onload = resolve;
    element.onerror = reject;
  });
}

describe("bound parameters", () => {
  test("a function definition's parameters are tagged with their index, where they're bound and where they're used", () => {
    const element = mount(definition());
    expect(params(element)).toEqual([
      null, // f
      null,
      "0", // x
      null,
      "1", // y
      null,
      null,
      "0", // x
      null,
      null,
      "1", // y
      null,
    ]);
  });

  test("a free symbol with a bound symbol's name isn't tagged", () => {
    const element = mount(chars("f(x)=x+1,x"));
    expect(params(element)).toEqual([
      null,
      null,
      "0",
      null,
      null,
      "0",
      null,
      null,
      null,
      null,
    ]);
  });

  describe("other binders", () => {
    const grammar = [defaultGrammar(), bindersGrammar()];

    test("a lambda's parameters are tagged", () => {
      const element = mount(chars("(a,b)↦b+a+c"), { grammar });
      expect(params(element)).toEqual([
        null,
        "0",
        null,
        "1",
        null,
        null,
        "1",
        null,
        "0",
        null,
        null,
      ]);
    });

    test("a limit's variable is tagged", () => {
      const element = mount(
        [
          bead(limitBead, {}, { lower: chars("x=0"), upper: null }),
          ...chars("x+a"),
        ],
        { grammar },
      );
      expect(params(element)).toEqual([null, "0", null, null]);
      const lower = element.querySelector(
        "[data-root] > [data-bead] [data-bead]",
      );
      expect(lower?.getAttribute("data-math-param")).toBe("0");
    });

    test("a set-builder's variable is tagged", () => {
      const element = mount(chars("{x:x>a}"), { grammar });
      expect(params(element)).toEqual([null, "0", null, "0", null, null, null]);
    });
  });

  test("turning the plugin off through defaults() takes the attributes away", () => {
    const element = mount(definition(), {
      plugins: [defaults({ parameters: false })],
    });
    expect(params(element).every((param) => param === null)).toBe(true);
  });

  describe("colors", () => {
    /** The colors of `x`, `y` and `=` in `f(x, y) = x² + y²`. */
    const colors = (element: Element) => {
      const all = beads(element);
      return [all[2]!, all[4]!, all[6]!].map((b) => getComputedStyle(b).color);
    };

    test("the default stylesheet doesn't color parameters", () => {
      const [x, y, equals] = colors(mount(definition()));
      expect(x).toBe(equals);
      expect(y).toBe(equals);
    });

    test("the parameter colors stylesheet colors each parameter by its index", async () => {
      await link("./parameter-colors.css");
      const [x, y, equals] = colors(mount(definition()));
      expect(x).not.toBe(equals);
      expect(y).not.toBe(equals);
      expect(x).not.toBe(y);
    });
  });
});
