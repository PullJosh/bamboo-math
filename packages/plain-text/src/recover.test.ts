import {
  bead,
  chars,
  fraction,
  matrix,
  subsup,
  type Strand,
} from "@bamboo-math/strands";
import { expect, test } from "vitest";
import { plainText } from "./index.js";

// Reading plain text that has problems (root ADR 0006), which is only ever
// something missing beside a slash or in a script.

const format = plainText();
const c = chars;
const frac = (numerator: Strand, denominator: Strand) =>
  bead(fraction, {}, { numerator, denominator });
const sup = (text: string) => bead(subsup, {}, { sup: c(text) });

test.each<[text: string, beads: Strand]>([
  ["x/", [frac(c("x"), [])]],
  ["/2", [frac([], c("2"))]],
  ["1//2", [frac([frac(c("1"), [])], c("2"))]],
  ["2+/", [...c("2+"), frac([], [])]],
  ["x^", [...c("x"), sup("")]],
  ["x_", [...c("x"), bead(subsup, {}, { sub: [] })]],
  ["(x^)+1", [...c("(x"), sup(""), ...c(")+1")]],
  [
    "[[1/,2]]",
    [
      bead(
        matrix,
        {},
        { cells: [[{ entry: [frac(c("1"), [])] }, { entry: c("2") }]] },
      ),
    ],
  ],
  ["", []],
])("recovering: %s", (text, beads) => {
  const { result, issues } = format.read(text, { recover: true });
  expect(result).toEqual(beads);
  expect(issues).not.toEqual([]);
  expect(issues).toEqual(format.read(text).issues);
});

test.each([
  "(x+1)/2 - sqrt(x^2 + 1)/root(3)(y)",
  "sum_(i=1)^n i^2 <= int_0^1 x dx + pi/2",
  "[[1,2/3],[x^-1,4]] = {(x+y=1),(x-y=3):}",
  "{(x, x>0),(-x, otherwise):} + |a/b|",
  "2 1/3 + 1/sin^2(x) -> x_1'",
])("every prefix of %s gives beads", (whole) => {
  for (let length = 0; length <= whole.length; length++) {
    const text = whole.slice(0, length);
    const { result } = format.read(text, { recover: true });
    expect(Array.isArray(result), text).toBe(true);
    const strict = format.read(text).result;
    if (strict) expect(result, text).toEqual(strict);
  }
  expect(format.read(whole).issues).toEqual([]);
});
