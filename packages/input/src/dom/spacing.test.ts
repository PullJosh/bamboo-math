import { afterEach, describe, expect, test } from "vitest";
import { bead, subsup, type Bead } from "@math-libraries/strands";
import { type PluginList } from "../index.js";
import { chars } from "../fixtures/index.js";
import { createInput } from "./index.js";
import { type CreateInputOptions } from "./create-input.js";
import "./defaults.css";

// The `spacing` plugin and its stylesheet (ADR 0036): operators, relations
// and punctuation spaced by their character, signs and function arguments
// settled by the parse, and scripts set snug. At 18px, TeX's thin, medium and
// thick spaces are 3px, 4px and 5px.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function mount(
  value: Bead[],
  options: Partial<CreateInputOptions<PluginList>> = {},
) {
  const element = document.createElement("span");
  element.style.fontSize = "18px";
  document.body.append(element);
  const input = createInput(element, { value, ...options });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  return { element, input };
}

/** A length in whole pixels, as measured. */
const px = (length: string) => Math.round(parseFloat(length));

/**
 * Each char bead that has space beside it, with the space before and after
 * it in pixels: its padding, and the margin before an argument's start.
 */
function spaces(element: Element): string[] {
  return [
    ...element.querySelectorAll<HTMLElement>('[data-bead="char"]'),
  ].flatMap((char) => {
    const style = getComputedStyle(char);
    const before = px(style.paddingLeft) + px(style.marginLeft);
    const after = px(style.paddingRight) + px(style.marginRight);
    return before || after ? [`${before} ${char.textContent} ${after}`] : [];
  });
}

type Case = [string, Bead[], Partial<CreateInputOptions<PluginList>>, string[]];

describe("spacing", () => {
  test.each<Case>([
    ["spaces an operation", chars("a−b"), {}, ["4 − 4"]],
    ["spaces a relation", chars("x=1"), {}, ["5 = 5"]],
    ["sets a sign snug", chars("−x"), {}, []],
    ["sets a sign after a relation snug", chars("x=−1"), {}, ["5 = 5"]],
    ["sets a sign after an operation snug", chars("a+−b"), {}, ["4 + 4"]],
    ["spaces after punctuation", chars("1,2"), {}, ["0 , 3"]],
    [
      "spaces an operator or relation that ends the input",
      chars("2="),
      {},
      ["5 = 5"],
    ],
    ["sets a sign in brackets snug", chars("(−2)"), {}, []],
    [
      "puts a thin space before a function's argument without brackets",
      chars("sinx"),
      {},
      ["3 x 0"],
    ],
    [
      "puts no space before a function's argument in brackets",
      chars("sin(x)"),
      {},
      [],
    ],
    [
      "sets a sign after a function name snug, as the parse reads it",
      chars("sin−x"),
      {},
      ["3 − 0"],
    ],
    [
      "sets scripts snug",
      [...chars("x"), bead(subsup, {}, { sub: null, sup: chars("a+b") })],
      {},
      [],
    ],
    [
      "spaces an operation, without a grammar",
      chars("a−b"),
      { grammar: null },
      ["4 − 4"],
    ],
    [
      "sets a sign at the start or after an opening bracket snug, without a grammar",
      chars("−x(−y)"),
      { grammar: null },
      [],
    ],
    [
      "spaces a minus after a function name, without a grammar",
      chars("sin−x"),
      { grammar: null },
      ["4 − 4"],
    ],
    [
      "spaces an operation in contents that don't parse",
      chars("1−y+"),
      {},
      ["4 − 4", "4 + 4"],
    ],
  ])("%s", (_, value, options, expected) => {
    const { element } = mount(value, options);
    expect(spaces(element)).toEqual(expected);
  });
});

describe("spacing while typing", () => {
  test("moves nothing already typed", () => {
    const { element, input } = mount(chars("x="));
    const left = () =>
      [...element.querySelectorAll('[data-bead="char"]')].map(
        (char) => char.getBoundingClientRect().left,
      );
    const typed: number[][] = [left()];
    for (const value of ["−", "1", "−", "y"]) {
      input.state = {
        ...input.state,
        root: [...input.state.root, ...chars(value)],
      };
      typed.push(left());
    }
    for (let i = 1; i < typed.length; i++) {
      expect(typed[i]!.slice(0, typed[i - 1]!.length)).toEqual(typed[i - 1]);
    }
  });
});
