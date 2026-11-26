import { afterEach, describe, expect, test } from "vitest";
import { defaultFunctions } from "@math-libraries/structs";
import { bindersGrammar } from "@math-libraries/strands/fixtures";
import {
  bead,
  defaultGrammar,
  defaults,
  subsupBead,
  type Bead,
  type PluginList,
} from "../index.js";
import { caret, chars } from "../fixtures/index.js";
import { createInput, type CreateInputOptions } from "./index.js";
import "./defaults.css";

// The `caretMatches` plugin in `defaults()`: while the input is focused, a
// bracket beside the caret and its partner get `data-math-caret-match="pair"`,
// and every occurrence of the variable at the caret gets
// `data-math-caret-match="symbol"`.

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

/** Each root bead's `data-math-caret-match`, or null where it has none. */
const matches = (element: Element) =>
  [...element.querySelectorAll("[data-root] > [data-bead]")].map((b) =>
    b.getAttribute("data-math-caret-match"),
  );

/** Which root beads are marked `pair`, as `^` under the text. */
const marked = (element: Element) =>
  matches(element)
    .map((match) => (match === "pair" ? "^" : " "))
    .join("")
    .trimEnd();

describe("caret matches for bracket pairs", () => {
  test("the caret just after an inner closing bracket marks the inner pair, not the outer", () => {
    const { element } = mount("(a+(b+c))", 8);
    expect(marked(element)).toBe("   ^   ^");
  });

  test("the caret just inside an opening bracket marks that pair", () => {
    const { element } = mount("(a+(b+c))", 4);
    expect(marked(element)).toBe("   ^   ^");
  });

  test("the caret just before an opening bracket marks that pair", () => {
    const { element } = mount("2(x+1)", 1);
    expect(marked(element)).toBe(" ^   ^");
  });

  test("nested brackets around one node pair from the inside out", () => {
    const { element } = mount("((x))", 1);
    expect(marked(element)).toBe("^   ^");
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

  test("absolute value bars pair the same way", () => {
    const { element } = mount("|a|+|b|", 7);
    expect(marked(element)).toBe("    ^ ^");
  });

  test("a function call's parens pair", () => {
    const { element } = mount("sin(x)", 6);
    expect(marked(element)).toBe("   ^ ^");
  });

  test("set braces pair", () => {
    const { element } = mount("{x}", 1);
    expect(marked(element)).toBe("^ ^");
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

  test("the caret on a function definition's parameter marks every occurrence of it", () => {
    const { element } = mount(definition(), 3, { structsContext });
    expect(symbols(element)).toBe("  ^  ^  ^");
  });

  test("the caret just before a symbol marks it too", () => {
    const { element } = mount(definition(), 8, { structsContext });
    expect(symbols(element)).toBe("  ^  ^  ^");
  });

  test("marks the occurrences with caret-match=symbol", () => {
    const { element } = mount("x+x", 1);
    expect(matches(element)).toEqual(["symbol", null, "symbol"]);
  });

  test("the caret on a free symbol marks the free occurrences, not a bound one with its name", () => {
    const { element } = mount("f(x)=x,x+x", 10, { structsContext });
    expect(symbols(element)).toBe("       ^ ^");
  });

  test("the caret on a bound symbol doesn't mark a free one with its name", () => {
    const { element } = mount("f(x)=x,x+x", 3, { structsContext });
    expect(symbols(element)).toBe("  ^  ^");
  });

  test("a symbol a lambda binds isn't marked from a free one with its name", () => {
    const { element } = mount("(x↦x+a)+x+x", 11, {
      grammar: [defaultGrammar(), bindersGrammar()],
    });
    expect(symbols(element)).toBe("        ^ ^");
  });

  test("another symbol bound by the same binder isn't marked", () => {
    const { element } = mount("f(x,y)=x+y", 3, { structsContext });
    expect(symbols(element)).toBe("  ^    ^");
  });

  test("the caret just inside the brackets around a symbol marks it", () => {
    const { element } = mount("(x)+x", 1);
    expect(symbols(element)).toBe(" ^  ^");
  });

  test("the caret inside a symbol written with several letters marks it", () => {
    const { element } = mount("cost+cost", 2, {
      grammar: [defaultGrammar({ names: { symbols: ["cost"] } })],
    });
    expect(symbols(element)).toBe("^^^^ ^^^^");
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
