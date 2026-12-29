import {
  bead,
  defaultGrammar,
  matrix,
  parseStructs,
  piecewise,
  radical,
  resolveGrammar,
  subsup,
  unread,
  type Strand,
} from "@bamboo-math/strands";
import { describe, expect, test } from "vitest";
import { frac, strand } from "./fixtures/index.js";
import { latex } from "./index.js";

// Reading LaTeX that has problems (root ADR 0006), as a text mode does while
// it's being typed.

const format = latex();
const read = (text: string) => format.read(text, { recover: true });

const bad = (text: string) => bead(unread, { format: "latex", text });
const s = strand;
const sup = (...parts: Parameters<typeof strand>) =>
  bead(subsup, {}, { sup: s(...parts) });
const table = (...rows: Strand[][]) =>
  bead(
    matrix,
    {},
    { cells: rows.map((row) => row.map((entry) => ({ entry }))) },
  );

const recovered: [name: string, text: string, beads: Strand][] = [
  // unsupported
  [
    "an unknown command inside a fraction",
    "\\frac{x+\\foo}{23}+1",
    s(
      {
        ...frac("", "23"),
        slots: { numerator: s("x+", bad("\\foo")), denominator: s("23") },
      },
      "+1",
    ),
  ],
  [
    "an environment it doesn't know, whole",
    "\\begin{align}x&=1\\end{align}+2",
    s(bad("\\begin{align}x&=1\\end{align}"), "+2"),
  ],
  [
    "cases with too many columns, whole",
    "\\begin{cases}x&y&z\\end{cases}",
    s(bad("\\begin{cases}x&y&z\\end{cases}")),
  ],
  // unmatchedBracket
  ["a brace that's never closed", "x+\\frac{1}{", s("x+", frac("1", ""))],
  ["a brace with nothing in it", "{", []],
  ["a brace that was never opened", "x}+1", s("x", bad("}"), "+1")],
  [
    "a square bracket never closed",
    "\\sqrt[3",
    s(bead(radical, {}, { index: s("3") })),
  ],
  [
    "an environment that's never ended",
    "\\begin{matrix}1&2\\\\3&",
    s(table([s("1"), s("2")], [s("3"), []])),
  ],
  [
    "an environment whose end is half written",
    "\\begin{matrix}1\\end{mat",
    s(table([s("1")])),
  ],
  [
    "an environment with another's end, whose name is kept",
    "\\begin{matrix}1\\end{foo}",
    s(table([s("1")]), "foo"),
  ],
  // missingOperand
  ["a command with no arguments", "\\frac", s(frac("", ""))],
  ["a script with nothing in it", "x^", s("x", sup())],
  [
    "a script with nothing in it, in a cell",
    "\\begin{matrix}x^&2\\end{matrix}",
    s(table([s("x", sup()), s("2")])),
  ],
  [
    "a name with no letters",
    "\\operatorname+1",
    s(bad("\\operatorname"), "+1"),
  ],
  // doubleScript
  ["a second superscript", "x^2^3", s("x", sup("2"), sup("3"))],
  // raggedRows
  [
    "rows of different lengths",
    "\\begin{matrix}1\\\\2&3\\end{matrix}",
    s(table([s("1"), []], [s("2"), s("3")])),
  ],
  [
    "a case with no condition yet",
    "\\begin{cases}x&x>0\\\\1\\end{cases}",
    s(
      bead(
        piecewise,
        { separator: "space" },
        {
          cases: [
            { value: s("x"), condition: s("x>0") },
            { value: s("1"), condition: [] },
          ],
        },
      ),
    ),
  ],
  // unexpected
  ["stray syntax", "a&b\\\\#", s("a", bad("&"), "b", bad("\\\\"), bad("#"))],
  ["an end with no beginning", "x\\end{matrix}", s("x", bad("\\end{matrix}"))],
  ["an environment's name half written", "\\begin{mat", s(bad("\\begin{mat"))],
  // empty
  ["nothing", "", []],
];

describe("recovering", () => {
  test.each(recovered)("%s: %s", (_, text, beads) => {
    const { result, issues } = read(text);
    expect(result).toEqual(beads);
    expect(issues).not.toEqual([]);
    expect(issues).toEqual(format.read(text).issues);
  });

  test("unread text is written back exactly", () => {
    const text = "\\foo\\frac{\\begin{align}x &= 1\\end{align}}{2}";
    expect(format.write(read(text).result)).toEqual({
      result: text,
      issues: [],
    });
  });

  test.each(["\\foo+1", "\\frac{\\foo}{2}"])(
    "contents that hold some don't parse: %s",
    (text) => {
      const { parselets } = resolveGrammar([defaultGrammar()]);
      const parsed = parseStructs(read(text).result, parselets, {});
      expect(parsed.result).toBeUndefined();
      expect(parsed.issues).toContainEqual(
        expect.objectContaining({ kind: "unsupported", beadType: "unread" }),
      );
    },
  );
});

const expressions = [
  "\\frac{x+1}{\\sqrt[3]{y}}-\\left(2x\\right)^{2}_1",
  "\\sum_{i=1}^{n}\\int_0^1 x\\,dx \\le \\lim_{x\\to 0}\\sin x",
  "\\begin{bmatrix}1&\\frac12\\\\3&4\\end{bmatrix}\\operatorname{lcm}(a,b)",
  "\\begin{cases}x&\\text{if }x>0\\\\-x&\\text{otherwise}\\end{cases}",
  "\\frac{\\begin{cases}x+y=1\\\\x-y=2\\end{cases}}{\\{1,2\\}}",
];

test.each(expressions)("every prefix of %s gives beads", (whole) => {
  for (let length = 0; length <= whole.length; length++) {
    const text = whole.slice(0, length);
    const { result } = read(text);
    expect(Array.isArray(result), text).toBe(true);
    const strict = format.read(text).result;
    if (strict) expect(result, text).toEqual(strict);
  }
  expect(format.read(whole).issues).toEqual([]);
});

test("nested problems don't take exponentially long", () => {
  const depth = 60;
  const text = "\\begin{matrix}1\\\\2&".repeat(depth);
  expect(read(text).result).toHaveLength(1);
});
