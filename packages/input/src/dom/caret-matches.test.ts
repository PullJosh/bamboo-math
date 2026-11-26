import { afterEach, describe, expect, test } from "vitest";
import { defaults, type Bead, type PluginList } from "../index.js";
import { caret, chars } from "../fixtures/index.js";
import { createInput, type CreateInputOptions } from "./index.js";
import "./defaults.css";

// The `caretMatches` plugin in `defaults()`: while the input is focused, a
// bracket beside the caret and its partner get `data-math-caret-match="pair"`.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Mounts a focused input holding `text`, with its caret at `gap`. */
function mount(
  text: string,
  gap: number,
  options: Partial<CreateInputOptions<PluginList>> = {},
) {
  const element = document.createElement("span");
  document.body.append(element);
  const value: Bead[] = chars(text);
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
  [...element.querySelectorAll("[data-root] > [data-bead]")].map((bead) =>
    bead.getAttribute("data-math-caret-match"),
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
    expect(matches(element)).toEqual([null, null, null, null, null]);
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
    const { element } = mount("(a)", 1);
    expect(matches(element)).toEqual(["pair", null, "pair"]);
  });

  test("turning it off through defaults() removes the marks", () => {
    const { element } = mount("(a+b)", 1, {
      plugins: [defaults({ caretMatches: false })],
    });
    expect(matches(element)).toEqual([null, null, null, null, null]);
  });
});

describe("the caret match stylesheet", () => {
  test("gives a marked bead a background the others don't have", () => {
    const { element } = mount("(a)", 1);
    const [open, a] = element.querySelectorAll("[data-root] > [data-bead]");
    expect(getComputedStyle(open!).backgroundColor).not.toBe(
      getComputedStyle(a!).backgroundColor,
    );
  });
});
