import { afterEach, describe, expect, test } from "vitest";
import { defaultFunctions } from "@bamboo-math/structs";
import { bindersGrammar } from "../binders.test-helper.js";
import { defaults, type PluginList } from "../index.js";
import { bead, defaultGrammar, type Bead } from "@bamboo-math/strands";
import { sumBead } from "../plugins/sums/index.js";
import { subsupBead } from "../plugins/scripts/index.js";
import { chars } from "../fixtures/index.js";
import { caret } from "../fixtures/scenarios.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import "./defaults.css";

// The `caretMatches` plugin in `defaults()`: while the input is focused, a
// bracket beside the caret and its partner get `data-bamboo-caret-match="pair"`,
// and every occurrence of the variable at the caret gets
// `data-bamboo-caret-match="symbol"`.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/**
 * Mounts a focused input holding `text` (or those beads), with its caret at
 * `gap` in the root strand.
 */
function mount(
  text: string | Bead[],
  gap: number,
  options: Partial<CreateInputOptions<PluginList>> = {},
) {
  const element = document.createElement("span");
  document.body.append(element);
  const value: Bead[] = typeof text === "string" ? chars(text) : text;
  const input = createInput(element, { value, ...options });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  input.focus();
  input.act((tx) => tx.select(caret(gap)));
  return { element, input };
}

/** Each root bead's `data-bamboo-caret-match`, or null where it has none. */
const matches = (element: Element) =>
  [...element.querySelectorAll("[data-root] > [data-bead]")].map((b) =>
    b.getAttribute("data-bamboo-caret-match"),
  );

/** Which root beads are marked `pair`, as `^` under the text. */
const marked = (element: Element) =>
  matches(element)
    .map((match) => (match === "pair" ? "^" : " "))
    .join("")
    .trimEnd();

describe("caret matches for bracket pairs", () => {
  test.each([
    [
      "the caret just after an inner closing bracket marks the inner pair, not the outer",
      "(a+(b+c))",
      8,
      "   ^   ^",
    ],
    [
      "the caret just inside an opening bracket marks that pair",
      "(a+(b+c))",
      4,
      "   ^   ^",
    ],
    [
      "the caret just before an opening bracket marks that pair",
      "2(x+1)",
      1,
      " ^   ^",
    ],
    [
      "nested brackets around one node pair from the inside out",
      "((x))",
      1,
      "^   ^",
    ],
    ["absolute value bars pair the same way", "|a|+|b|", 7, "    ^ ^"],
    ["a function call's parens pair", "sin(x)", 6, "   ^ ^"],
    ["brackets around something unfinished pair", "(1+)", 4, "^  ^"],
    ["set braces pair", "{x}", 1, "^ ^"],
  ])("%s", (_name, text, gap, expected) => {
    const { element } = mount(text, gap);
    expect(marked(element)).toBe(expected);
  });

  test("moving the caret away from the brackets removes the marks", () => {
    const { element, input } = mount("(a+b)", 1);
    input.act((tx) => tx.select(caret(2)));
    expect(marked(element)).toBe("");
  });

  test("blurring the input removes the marks, and focusing it restores them", () => {
    const { element, input } = mount("(a+b)", 1);
    input.blur();
    expect(marked(element)).toBe("");
    input.focus();
    expect(marked(element)).toBe("^   ^");
  });

  test("marks the pair with caret-match=pair", () => {
    const { element } = mount("(2)", 1);
    expect(matches(element)).toEqual(["pair", null, "pair"]);
  });

  test("turning it off through defaults() removes the marks", () => {
    const { element } = mount("(a+b)", 1, {
      plugins: [defaults({ caretMatches: false })],
    });
    expect(matches(element)).toEqual([null, null, null, null, null]);
  });
});

describe("caret matches for symbols", () => {
  /** `f` as a function, so `f(x)` is a call. */
  const structsContext = {
    functions: [...defaultFunctions, { name: "f", parenthesesRequired: true }],
  };

  /** Which root beads are marked `symbol`, as `^` under the text. */
  const symbols = (element: Element) =>
    matches(element)
      .map((match) => (match === "symbol" ? "^" : " "))
      .join("")
      .trimEnd();

  /** `f(x) = x² + x`. */
  const definition = () => [
    ...chars("f(x)=x"),
    bead(subsupBead, {}, { sup: chars("2"), sub: null }),
    ...chars("+x"),
  ];

  /** The default grammar, with lambdas. */
  const lambdas = { grammar: [defaultGrammar(), bindersGrammar()] };

  test.each<
    [
      string,
      string | Bead[],
      number,
      Partial<CreateInputOptions<PluginList>>,
      string,
    ]
  >([
    [
      "the caret on a function definition's parameter marks every occurrence of it",
      definition(),
      3,
      { structsContext },
      "  ^  ^  ^",
    ],
    [
      "the caret just before a symbol marks it too",
      definition(),
      8,
      { structsContext },
      "  ^  ^  ^",
    ],
    [
      "the caret on a free symbol marks the free occurrences, not a bound one with its name",
      "f(x)=x,x+x",
      10,
      { structsContext },
      "       ^ ^",
    ],
    [
      "the caret on a bound symbol doesn't mark a free one with its name",
      "f(x)=x,x+x",
      3,
      { structsContext },
      "  ^  ^",
    ],
    [
      "a symbol a lambda binds isn't marked from a free one with its name",
      "(x↦x+a)+x+x",
      11,
      lambdas,
      "        ^ ^",
    ],
    [
      "another symbol bound by the same binder isn't marked",
      "f(x,y)=x+y",
      3,
      { structsContext },
      "  ^    ^",
    ],
    [
      "the caret just inside the brackets around a symbol marks it",
      "(x)+x",
      1,
      {},
      " ^  ^",
    ],
    [
      "the caret inside a symbol written with several letters marks it",
      "cost+cost",
      2,
      { grammar: [defaultGrammar({ names: { symbols: ["cost"] } })] },
      "^^^^ ^^^^",
    ],
    ["a symbol with no other occurrence isn't marked", "x+y", 1, {}, ""],
    [
      "a bound symbol with no other occurrence isn't marked",
      "f(x)=2",
      3,
      { structsContext },
      "",
    ],
    [
      "a free symbol whose only namesake is bound elsewhere isn't marked",
      "f(x)=x,x",
      8,
      { structsContext },
      "",
    ],
  ])("%s", (_name, value, gap, options, expected) => {
    const { element } = mount(value, gap, options);
    expect(symbols(element)).toBe(expected);
  });

  /** `text`, then a subscript `sub`. */
  const subscripted = (text: string, sub: string) => [
    ...chars(text),
    bead(subsupBead, {}, { sub: chars(sub), sup: null }),
  ];

  test.each<[string, Bead[], number, string[], string[]]>([
    [
      "a bound symbol's name in another name's subscript isn't marked",
      subscripted("f(x)=x+v", "max"),
      3,
      [],
      ["x", "x"],
    ],
    [
      "a free symbol's name in another name's subscript isn't marked",
      subscripted("x+x+v", "max"),
      1,
      [],
      ["x", "x"],
    ],
    [
      "a symbol used as an index is marked",
      subscripted("n+a", "n"),
      1,
      ["a"],
      ["n", "n"],
    ],
    [
      "a name with another subscript isn't marked",
      [
        ...subscripted("v", "1"),
        ...subscripted("+v", "2"),
        ...subscripted("+v", "1"),
        ...chars("+v"),
      ],
      2,
      [],
      ["v", "1", "v", "1"],
    ],
    [
      "an indexed variable is marked whatever its index",
      [...subscripted("a", "1"), ...subscripted("+a", "2")],
      2,
      ["a"],
      ["a", "1", "a", "2"],
    ],
  ])("%s", (_name, value, gap, indexed, expected) => {
    const { element } = mount(value, gap, {
      structsContext: { ...structsContext, indexed },
    });
    const found = [
      ...element.querySelectorAll('[data-bamboo-caret-match="symbol"]'),
    ];
    expect(found.map((b) => b.textContent)).toEqual(expected);
  });

  /** `∑_{n=1}^5 n² + n + n`. */
  const sum = [
    bead(sumBead, {}, { lower: chars("n=1"), upper: chars("5") }),
    ...chars("n"),
    bead(subsupBead, {}, { sup: chars("2"), sub: null }),
    ...chars("+n+n"),
  ];

  test.each<[string, number, string[], (string | null)[]]>([
    [
      "a sum's index is marked below the sign and in the summand",
      2,
      ["n", "n"],
      [null, "symbol", null, null, null, null, null],
    ],
    [
      "the same name after the sum is another symbol",
      5,
      ["n", "n"],
      [null, null, null, null, "symbol", null, "symbol"],
    ],
  ])("%s", (_name, gap, marks, roots) => {
    const { element } = mount(sum, gap);
    const found = [
      ...element.querySelectorAll('[data-bamboo-caret-match="symbol"]'),
    ];
    expect(found.map((b) => b.textContent)).toEqual(marks);
    expect(matches(element)).toEqual(roots);
  });

  test("marks the occurrences with caret-match=symbol", () => {
    const { element } = mount("x+x", 1);
    expect(matches(element)).toEqual(["symbol", null, "symbol"]);
  });

  test("moving the caret off the symbol removes the marks", () => {
    const { element, input } = mount("x+x+1", 1);
    input.act((tx) => tx.select(caret(5)));
    expect(symbols(element)).toBe("");
  });

  test("blurring the input removes the marks, and focusing it restores them", () => {
    const { element, input } = mount("x+x", 1);
    input.blur();
    expect(symbols(element)).toBe("");
    input.focus();
    expect(symbols(element)).toBe("^ ^");
  });
});

describe("the caret match stylesheet", () => {
  test("gives a marked bead a background the others don't have", () => {
    const { element } = mount("(2)", 1);
    const [open, two] = element.querySelectorAll("[data-root] > [data-bead]");
    expect(getComputedStyle(open!).backgroundColor).not.toBe(
      getComputedStyle(two!).backgroundColor,
    );
  });
});
