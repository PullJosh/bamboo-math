import { afterEach, describe, expect, test } from "vitest";
import { defaultFunctions } from "@math-libraries/structs";
import {
  bead,
  defaultGrammar,
  defaults,
  fraction,
  subsup,
  type Bead,
  type PluginList,
} from "../index.js";
import { chars } from "../fixtures/index.js";
import { createInput, type CreateInputOptions } from "./index.js";
import "./defaults.css";

// Italic letters (ADR 0035) and the `uprightNames` plugin's semantic styles:
// what's drawn upright because of what it means.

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

/** The char beads' elements, in document order. */
const charsOf = (element: Element) => [
  ...element.querySelectorAll<HTMLElement>('[data-bead="char"]'),
];

/** Each char bead's text, and whether it's drawn `italic` or `normal`. */
const slants = (element: Element) =>
  charsOf(element).map(
    (char) => `${char.textContent} ${getComputedStyle(char).fontStyle}`,
  );

describe("letters", () => {
  test("are italic, and digits and operators upright", () => {
    const { element } = mount(chars("x+2"));
    expect(slants(element)).toEqual(["x italic", "+ normal", "2 normal"]);
  });

  test("are italic in an input with no grammar", () => {
    const { element } = mount(chars("x+2"), { grammar: null });
    expect(slants(element)).toEqual(["x italic", "+ normal", "2 normal"]);
  });

  test("are italic in lowercase Greek, and upright in uppercase Greek", () => {
    const { element } = mount(chars("αΓ"), { grammar: null });
    expect(slants(element)).toEqual(["α italic", "Γ normal"]);
  });

  test("are upright where a styler sets them upright", () => {
    const { element } = mount(chars("x"), { grammar: null });
    charsOf(element)[0]!.setAttribute("data-math-upright", "");
    expect(slants(element)).toEqual(["x normal"]);
  });

  test("of a symbol written with several letters stay italic, snug as one word", () => {
    const { element } = mount(chars("cost"), {
      grammar: [defaultGrammar({ names: { symbols: ["cost"] } })],
    });
    expect(slants(element)).toEqual([
      "c italic",
      "o italic",
      "s italic",
      "t italic",
    ]);
    const boxes = charsOf(element).map((char) => char.getBoundingClientRect());
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i]!.left).toBeCloseTo(boxes[i - 1]!.right, 1);
    }
  });
});

describe("the uprightNames plugin", () => {
  test("sets a function's name upright and its argument italic", () => {
    // Beads hold no spaces, so `sin x` is typed as `sinx`.
    const { element } = mount(chars("sinx"));
    expect(slants(element)).toEqual([
      "s normal",
      "i normal",
      "n normal",
      "x italic",
    ]);
  });

  test("sets the name of a function the structs context declares upright", () => {
    const { element } = mount(chars("lcm(a,b)"), {
      structsContext: {
        functions: [
          ...defaultFunctions,
          { name: "lcm", parenthesesRequired: true },
        ],
      },
    });
    expect(slants(element).slice(0, 5)).toEqual([
      "l normal",
      "c normal",
      "m normal",
      "( normal",
      "a italic",
    ]);
  });

  test("leaves a function named by one letter italic", () => {
    const { element } = mount(chars("f(x)"), {
      structsContext: {
        functions: [
          ...defaultFunctions,
          { name: "f", parenthesesRequired: true },
        ],
      },
    });
    expect(slants(element)).toEqual([
      "f italic",
      "( normal",
      "x italic",
      ") normal",
    ]);
  });

  test("sets π upright, and leaves e and i italic", () => {
    const { element } = mount(chars("π+e+i"));
    expect(slants(element)).toEqual([
      "π normal",
      "+ normal",
      "e italic",
      "+ normal",
      "i italic",
    ]);
  });

  test("sets e and i upright too with uprightLetterConstants", () => {
    const { element } = mount(chars("π+e+i"), {
      plugins: [defaults({ uprightNames: { uprightLetterConstants: true } })],
    });
    expect(slants(element)).toEqual([
      "π normal",
      "+ normal",
      "e normal",
      "+ normal",
      "i normal",
    ]);
  });

  test("sets a descriptive subscript upright", () => {
    const { element } = mount([
      ...chars("v"),
      bead(subsup, {}, { sub: chars("max"), sup: null }),
    ]);
    expect(slants(element)).toEqual([
      "v italic",
      "m normal",
      "a normal",
      "x normal",
    ]);
  });

  test("leaves the subscript of a symbol the structs context indexes italic", () => {
    const { element } = mount(
      [...chars("x"), bead(subsup, {}, { sub: chars("i"), sup: null })],
      { structsContext: { indexed: ["x"] } },
    );
    expect(slants(element)).toEqual(["x italic", "i italic"]);
  });

  test("sets a derivative's d's upright and its variable italic", () => {
    const { element } = mount([
      bead(fraction, {}, { numerator: chars("d"), denominator: chars("dx") }),
    ]);
    expect(slants(element)).toEqual(["d normal", "d normal", "x italic"]);
  });

  test("sets the d's of dy/dx upright, and leaves y and x italic", () => {
    const { element } = mount([
      bead(fraction, {}, { numerator: chars("dy"), denominator: chars("dx") }),
    ]);
    expect(slants(element)).toEqual([
      "d normal",
      "y italic",
      "d normal",
      "x italic",
    ]);
  });

  test("leaves a fraction that isn't a derivative italic", () => {
    const { element } = mount([
      bead(fraction, {}, { numerator: chars("d"), denominator: chars("x") }),
    ]);
    expect(slants(element)).toEqual(["d italic", "x italic"]);
  });

  test("leaves a symbol written with several letters italic", () => {
    const { element } = mount(chars("cost"), {
      grammar: [defaultGrammar({ names: { symbols: ["cost"] } })],
    });
    expect(slants(element).every((slant) => slant.endsWith("italic"))).toBe(
      true,
    );
  });

  test("turned off through defaults(), leaves every letter italic", () => {
    const { element } = mount(chars("sinπ"), {
      plugins: [defaults({ uprightNames: false })],
    });
    expect(slants(element)).toEqual([
      "s italic",
      "i italic",
      "n italic",
      "π italic",
    ]);
  });

  test("changes a letter's slant only when typing makes a name, without moving any bead", () => {
    // Beads hold no spaces, so `sin x` is typed as `sinx`.
    const { element, input } = mount(chars("six"));
    expect(slants(element)).toEqual(["s italic", "i italic", "x italic"]);
    const before = charsOf(element).map((c) => c.getBoundingClientRect().left);
    input.act((tx) =>
      tx.replaceRange({ path: [], start: 2, end: 2 }, chars("n")),
    );
    expect(slants(element)).toEqual([
      "s normal",
      "i normal",
      "n normal",
      "x italic",
    ]);
    const boxes = charsOf(element).map((c) => c.getBoundingClientRect());
    // The first bead stays put, and each bead starts where the one before
    // it ends: only the glyphs changed, never the spacing around them.
    expect(boxes[0]!.left).toBeCloseTo(before[0]!, 1);
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i]!.left).toBeCloseTo(boxes[i - 1]!.right, 1);
    }
  });
});
