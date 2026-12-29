import { describe, expect, test } from "vitest";
import { latex } from "@bamboo-math/latex";
import { nemeth } from "@bamboo-math/nemeth";
import { plainText } from "@bamboo-math/plain-text";
import { ueb } from "@bamboo-math/ueb";
import type { Format, Position } from "@bamboo-math/strands";
import { defaults, resolvePlugins } from "./index.js";
import { at, inCell, inSlot } from "./fixtures/scenarios.js";
import { rangeOf } from "./range.js";
import { offsetOf, positionAt, selectionAt } from "./text-positions.js";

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
      ["1|/2", at(1, inSlot(0, "numerator"))],
      ["1/|2", at(0, inSlot(0, "denominator"))],
      ["x|^2", at(1)],
      ["x^|2", at(0, inSlot(1, "sup"))],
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
  ["x\\si|n y", at(4)],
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

// What a selected run of a text, between `[[` and `]]`, is in its beads.
describe.each([
  [
    plainText(),
    [
      ["[[1]]/2", at(0, inSlot(0, "numerator")), 1],
      ["1/[[2]]", at(0, inSlot(0, "denominator")), 1],
      ["1[[/2]]", at(0, inSlot(0, "denominator")), 1],
      ["1[[/]]2", at(0), 1],
      ["[[1/2]]", at(0), 1],
      ["[[1/2+]]3", at(0), 2],
      ["(x+[[1]])/2", at(2, inSlot(0, "numerator")), 1],
      ["x^[[2]]", at(0, inSlot(1, "sup")), 1],
      ["x[[^2]]", at(1), 1],
      ["[[sqrt]](x)", at(0), 1],
    ],
  ],
  [
    latex(),
    [
      ["\\frac{[[1]]}{2}", at(0, inSlot(0, "numerator")), 1],
      ["\\[[fra]]c{1}{2}", at(0), 1],
      ["2\\s[[i]]n x", at(1), 3],
      ["x+\\[[pi]]", at(2), 1],
    ],
  ],
  [
    nemeth(),
    [
      ["#3[[4]]5", at(1), 1],
      ["?1/[[2]]#", at(0, inSlot(0, "denominator")), 1],
      ["?1[[/]]2#", at(0), 1],
    ],
  ],
  [
    ueb(),
    [
      ["#c[[d]]e", at(1), 1],
      ["#[[a]]/b", at(0, inSlot(0, "numerator")), 1],
      ["#a/[[b]]", at(0, inSlot(0, "denominator")), 1],
    ],
  ],
] as [Format, [string, Position, number][]][])(
  "the selection, %#",
  (format, cases) => {
    test.each(cases)("%s", (marked, { path, gap }, count) => {
      // Braille is written here in ASCII, a character for each cell.
      const spell = (text: string) => format.respell?.(text) ?? text;
      const [before, selected, after] = marked
        .split(/\[\[|\]\]/)
        .map((part) => spell(part)) as [string, string, string];
      const text = before + selected + after;
      const { result: root, sourceMap } = format.read(text, { recover: true });
      const range = {
        start: before.length,
        end: before.length + selected.length,
      };
      expect(selectionAt(range, { text, root, sourceMap }, config)).toEqual({
        anchor: { path, gap },
        head: { path, gap: gap + count },
      });
    });
  },
);

test("a selection across two slots covers both, and no more", () => {
  const { result: root, sourceMap } = plainText().read("12/34", {
    recover: true,
  });
  const whole = { text: "12/34", root, sourceMap };
  const selection = selectionAt({ start: 1, end: 4 }, whole, config)!;
  expect(rangeOf(root, selection, config)).toMatchObject({ kind: "slots" });
});

test("a selected space is no beads", () => {
  const text = "\\pi x";
  const { result: root, sourceMap } = latex().read(text, { recover: true });
  expect(
    selectionAt({ start: 3, end: 4 }, { text, root, sourceMap }, config),
  ).toBeUndefined();
});
