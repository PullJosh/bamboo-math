import { afterEach, describe, expect, test } from "vitest";
import { defaultFunctions } from "@bamboo-math/structs";
import { bindersGrammar } from "../binders.test-helper.js";
import { defaults, type PluginList } from "../index.js";
import { bead, defaultGrammar, type Bead } from "@bamboo-math/strands";
import { limitBead } from "../plugins/limits/index.js";
import { sumBead } from "../plugins/sums/index.js";
import { subsupBead } from "../plugins/scripts/index.js";
import { chars } from "../fixtures/index.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import "./defaults.css";

// The `parameters` plugin in `defaults()` (ADR 0035): every symbol a binder
// binds is tagged `data-bamboo-param` with its index among the binder's bound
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

/** Each root bead's `data-bamboo-param`, or null where it has none. */
const params = (element: Element) =>
  beads(element).map((b) => b.getAttribute("data-bamboo-param"));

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
  /** The default grammar, with lambdas, limits and set-builders. */
  const binders = { grammar: [defaultGrammar(), bindersGrammar()] };

  test.each<
    [string, Bead[], Partial<CreateInputOptions<PluginList>>, (string | null)[]]
  >([
    [
      "a function definition's parameters are tagged with their index, where they're bound and where they're used",
      definition(),
      {},
      // f ( x , y ) = x ² + y ²
      [null, null, "0", null, "1", null, null, "0", null, null, "1", null],
    ],
    [
      "a free symbol with a bound symbol's name isn't tagged",
      chars("f(x)=x+1,x"),
      {},
      [null, null, "0", null, null, "0", null, null, null, null],
    ],
    [
      "a lambda's parameters are tagged",
      chars("(a,b)↦b+a+c"),
      binders,
      [null, "0", null, "1", null, null, "1", null, "0", null, null],
    ],
    [
      "a set-builder's variable is tagged",
      chars("{x:x>a}"),
      binders,
      [null, "0", null, "0", null, null, null],
    ],
  ])("%s", (_name, value, options, expected) => {
    expect(params(mount(value, options))).toEqual(expected);
  });

  /** `f(x)=x+`, then `name` with the subscript `sub`. */
  const subscripted = (name: string, sub: Bead[]) => [
    ...chars(`f(x)=x+${name}`),
    bead(subsupBead, {}, { sub, sup: null }),
  ];

  test.each<[string, Bead[], string[], string[]]>([
    [
      "a letter in a name's subscript isn't tagged",
      subscripted("v", chars("max")),
      [],
      ["x", "x"],
    ],
    [
      "a parameter that's an index is tagged",
      subscripted("a", chars("x")),
      ["a"],
      ["x", "x", "x"],
    ],
    [
      "a letter in the subscript of a name that's an index isn't tagged",
      subscripted("a", [
        ...chars("n"),
        bead(subsupBead, {}, { sub: chars("x"), sup: null }),
      ]),
      ["a"],
      ["x", "x"],
    ],
  ])("%s", (_name, value, indexed, expected) => {
    const element = mount(value, {
      structsContext: { ...structsContext, indexed },
    });
    const tagged = [...element.querySelectorAll("[data-bamboo-param]")];
    expect(tagged.map((b) => b.textContent)).toEqual(expected);
  });

  test("a sum's index is tagged below the sign and in the summand", () => {
    const element = mount([
      bead(sumBead, {}, { lower: chars("n=1"), upper: chars("5") }),
      ...chars("n+n"),
    ]);
    expect(params(element)).toEqual([null, "0", null, null]);
    expect(element.querySelectorAll("[data-bamboo-param]")).toHaveLength(2);
  });

  test("a limit's variable is tagged", () => {
    const element = mount(
      [
        bead(limitBead, {}, { lower: chars("x=0"), upper: null }),
        ...chars("x+a"),
      ],
      binders,
    );
    expect(params(element)).toEqual([null, "0", null, null]);
    const lower = element.querySelector(
      "[data-root] > [data-bead] [data-bead]",
    );
    expect(lower?.getAttribute("data-bamboo-param")).toBe("0");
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
