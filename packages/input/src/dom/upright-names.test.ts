import { afterEach, describe, expect, test } from "vitest";
import { defaultFunctions } from "@bamboo-math/structs";
import { defaults, type PluginList } from "../index.js";
import {
  bead,
  defaultGrammar,
  fraction,
  subsup,
  type Bead,
} from "@bamboo-math/strands";
import { chars } from "../fixtures/index.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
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

/** Options whose structs context declares `name` as a function too. */
const declaring = (name: string) => ({
  structsContext: {
    functions: [...defaultFunctions, { name, parenthesesRequired: true }],
  },
});

/** Options whose grammar reads `cost` as one symbol. */
const costGrammar = {
  grammar: [defaultGrammar({ names: { symbols: ["cost"] } })],
};

type Case = [string, Bead[], Partial<CreateInputOptions<PluginList>>, string[]];

describe("letters", () => {
  test.each<Case>([
    [
      "are italic, and digits and operators upright",
      chars("x+2"),
      {},
      ["x italic", "+ normal", "2 normal"],
    ],
    [
      "are italic in an input with no grammar",
      chars("x+2"),
      { grammar: null },
      ["x italic", "+ normal", "2 normal"],
    ],
    [
      "are italic in lowercase Greek, and upright in uppercase Greek",
      chars("αΓ"),
      { grammar: null },
      ["α italic", "Γ normal"],
    ],
  ])("%s", (_name, value, options, expected) => {
    const { element } = mount(value, options);
    expect(slants(element)).toEqual(expected);
  });

  test("are upright where a styler sets them upright", () => {
    const { element } = mount(chars("x"), { grammar: null });
    charsOf(element)[0]!.setAttribute("data-bamboo-upright", "");
    expect(slants(element)).toEqual(["x normal"]);
  });

  test("of a symbol written with several letters stay italic, snug as one word", () => {
    const { element } = mount(chars("cost"), costGrammar);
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
  // Beads hold no spaces, so `sin x` is typed as `sinx`.
  test.each<Case>([
    [
      "sets a function's name upright and its argument italic",
      chars("sinx"),
      {},
      ["s normal", "i normal", "n normal", "x italic"],
    ],
    [
      "sets the name of a function the structs context declares upright",
      chars("lcm(a,b)"),
      declaring("lcm"),
      [
        "l normal",
        "c normal",
        "m normal",
        "( normal",
        "a italic",
        ", normal",
        "b italic",
        ") normal",
      ],
    ],
    [
      "leaves a function named by one letter italic",
      chars("f(x)"),
      declaring("f"),
      ["f italic", "( normal", "x italic", ") normal"],
    ],
    [
      "sets π upright, and leaves e and i italic",
      chars("π+e+i"),
      {},
      ["π normal", "+ normal", "e italic", "+ normal", "i italic"],
    ],
    [
      "sets e and i upright too with uprightLetterConstants",
      chars("π+e+i"),
      {
        plugins: [defaults({ uprightNames: { uprightLetterConstants: true } })],
      },
      ["π normal", "+ normal", "e normal", "+ normal", "i normal"],
    ],
    [
      "sets a descriptive subscript upright",
      [...chars("v"), bead(subsup, {}, { sub: chars("max"), sup: null })],
      {},
      ["v italic", "m normal", "a normal", "x normal"],
    ],
    [
      "leaves the subscript of a symbol the structs context indexes italic",
      [...chars("x"), bead(subsup, {}, { sub: chars("i"), sup: null })],
      { structsContext: { indexed: ["x"] } },
      ["x italic", "i italic"],
    ],
    [
      "sets a derivative's d's upright and its variable italic",
      [bead(fraction, {}, { numerator: chars("d"), denominator: chars("dx") })],
      {},
      ["d normal", "d normal", "x italic"],
    ],
    [
      "sets the d's of dy/dx upright, and leaves y and x italic",
      [
        bead(
          fraction,
          {},
          { numerator: chars("dy"), denominator: chars("dx") },
        ),
      ],
      {},
      ["d normal", "y italic", "d normal", "x italic"],
    ],
    [
      "leaves a fraction that isn't a derivative italic",
      [bead(fraction, {}, { numerator: chars("d"), denominator: chars("x") })],
      {},
      ["d italic", "x italic"],
    ],
    [
      "leaves a symbol written with several letters italic",
      chars("cost"),
      costGrammar,
      ["c italic", "o italic", "s italic", "t italic"],
    ],
    [
      "turned off through defaults(), leaves every letter italic",
      chars("sinπ"),
      { plugins: [defaults({ uprightNames: false })] },
      ["s italic", "i italic", "n italic", "π italic"],
    ],
  ])("%s", (_name, value, options, expected) => {
    const { element } = mount(value, options);
    expect(slants(element)).toEqual(expected);
  });

  test("changes a letter's slant when a new structs context makes a name, keeping the state", () => {
    const { element, input } = mount(chars("foo"));
    input.act((tx) => tx.select({ path: [], gap: 1 }));
    const { state } = input;
    const { structsContext } = declaring("foo");
    input.structsContext = structsContext;
    expect(slants(element)).toEqual(["f normal", "o normal", "o normal"]);
    expect(input.state).toBe(state);

    const observer = new MutationObserver(() => {});
    observer.observe(element, {
      attributes: true,
      childList: true,
      subtree: true,
    });
    input.structsContext = structsContext;
    expect(observer.takeRecords()).toEqual([]);
    input.structsContext = undefined;
    expect(slants(element)).toEqual(["f italic", "o italic", "o italic"]);
    observer.disconnect();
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
    // it ends: only the glyphs changed, never the spacing around them. The
    // `x` after the caret now starts `sin`'s argument, so it gets the thin
    // space before it (ADR 0036).
    expect(boxes[0]!.left).toBeCloseTo(before[0]!, 1);
    const x = charsOf(element)[3]!;
    const thin = parseFloat(getComputedStyle(x).marginLeft);
    expect(thin).toBeCloseTo(parseFloat(getComputedStyle(x).fontSize) / 6, 1);
    for (let i = 1; i < boxes.length; i++) {
      const gap = i === 3 ? thin : 0;
      expect(boxes[i]!.left).toBeCloseTo(boxes[i - 1]!.right + gap, 1);
    }
  });
});
