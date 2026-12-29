import { describe, expect, test } from "vitest";
import { latex } from "@bamboo-math/latex";
import { plainText } from "@bamboo-math/plain-text";
import type { Format, Position } from "@bamboo-math/strands";
import { defaults, resolvePlugins } from "./index.js";
import { at, inCell, inSlot } from "./fixtures/scenarios.js";
import { offsetOf, positionAt } from "./text-positions.js";

// Where a caret in a text is among the beads it reads as. `|` is the caret.

const config = resolvePlugins([defaults()]);

function read(format: Format, marked: string) {
  const offset = marked.indexOf("|");
  const text = marked.slice(0, offset) + marked.slice(offset + 1);
  const { result: root, sourceMap } = format.read(text, { recover: true });
  return { offset, text: { text, root, sourceMap } };
}

describe.each([
  [
    latex(),
    [
      ["|x+y", at(0)],
      ["x+|y", at(2)],
      ["x+y|", at(3)],
      ["\\frac{1|}{2}", at(1, inSlot(0, "numerator"))],
      ["\\frac{|}{2}", at(0, inSlot(0, "numerator"))],
      ["\\frac{}{|}", at(0, inSlot(0, "denominator"))],
      ["\\frac{1}{2}|", at(1)],
      ["x^{2|}", at(1, inSlot(1, "sup"))],
      [
        "\\begin{matrix}1&2\\\\3&|\\end{matrix}",
        at(0, inCell(0, "cells", 1, 1, "entry")),
      ],
    ],
  ],
  [
    plainText(),
    [
      // Typing here goes after the fraction.
      ["1/2|", at(1)],
      ["sqrt(x|)", at(1, inSlot(0, "radicand"))],
    ],
  ],
] as [Format, [string, Position][]][])("%#", (format, cases) => {
  test.each(cases)("%s", (marked, position) => {
    const { offset, text } = read(format, marked);
    expect(positionAt(offset, text, format, {}, config)).toEqual(position);
    expect(offsetOf(position, text, format, {}, config)).toBe(offset);
  });
});

test.each<[string, Position]>([
  ["x+\\fr|ac{1}{2}", at(2)],
  ["x\\si|n y", at(3)],
  ["\\begin{mat|rix}1\\end{matrix}", at(0, inCell(0, "cells", 0, 0, "entry"))],
])("in the middle of something, the nearest: %s", (marked, position) => {
  const { offset, text } = read(latex(), marked);
  expect(positionAt(offset, text, latex(), {}, config)).toEqual(position);
});

test("every caret in a text is somewhere in its beads", () => {
  const format = latex();
  const text =
    "\\frac{x+\\foo}{\\sqrt[3]{}}^2\\begin{cases}1&2\\\\3\\end{cases}}";
  const { result: root, sourceMap } = format.read(text, { recover: true });
  for (let offset = 0; offset <= text.length; offset++) {
    const whole = { text, root, sourceMap };
    const position = positionAt(offset, whole, format, {}, config);
    expect(offsetOf(position, whole, format, {}, config)).toBeTypeOf("number");
  }
});
