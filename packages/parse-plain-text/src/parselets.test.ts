import {
  bead,
  chars,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
  type Strand,
} from "@bamboo-math/strands";
import { describe, expect, test } from "vitest";
import { parsePlainText } from "./index.js";

const c = chars;
const frac = (numerator: Strand | string, denominator: Strand | string) =>
  bead(fraction, {}, { numerator: s(numerator), denominator: s(denominator) });
const sup = (strand: Strand | string) => bead(subsup, {}, { sup: s(strand) });
const sub = (strand: Strand | string) => bead(subsup, {}, { sub: s(strand) });
const root = (radicand: Strand | string, index?: string) =>
  bead(
    radical,
    {},
    { radicand: s(radicand), ...(index && { index: c(index) }) },
  );
const s = (strand: Strand | string) =>
  typeof strand === "string" ? c(strand) : strand;

const cases = (table: [string, Strand][]) =>
  test.each(table)("%s", (text, expected) => {
    const { result, issues } = parsePlainText(text);
    expect(issues).toEqual([]);
    expect(result).toEqual(expected);
  });

describe("characters", () => {
  cases([
    ["x + 1", c("x+1")],
    ["2x-3", c("2x−3")],
    ["2*x", c("2⋅x")],
    ["12.5", c("12.5")],
    [".5", c(".5")],
    ["-x", c("−x")],
    ["x <= 3", c("x≤3")],
    ["1 >= y != z", c("1≥y≠z")],
    ["a ~~ b", c("a≈b")],
    ["x -> 0", c("x→0")],
    ["2 +- 1", c("2±1")],
    ["1, 2, ..., n", c("1,2,…,n")],
    ["f'(x)", c("f′(x)")],
    ["n!", c("n!")],
    ["2 × 3 ÷ 4", c("2×3÷4")],
    ["x² ∈ ℝ", c("x²∈ℝ")],
    ["x+", c("x+")],
    ["=", c("=")],
    ["(x", c("(x")],
    ["x)", c("x)")],
    ["[0, 1)", c("[0,1)")],
    ["{x | x > 0}", c("{x|x>0}")],
    ["|x-1| + 2", c("|x−1|+2")],
    ["||x|-1|", c("||x|−1|")],
  ]);
});

describe("words", () => {
  cases([
    ["pi", c("π")],
    ["2pi", c("2π")],
    ["alpha + Omega", c("α+Ω")],
    ["oo", c("∞")],
    ["pix", c("pix")],
    ["cost", c("cost")],
    ["sin(x)", c("sin(x)")],
    ["abs(x)", c("abs(x)")],
    ["if", c("if")],
  ]);
});

describe("fractions", () => {
  cases([
    ["1/2", [frac("1", "2")]],
    ["1/2x", [frac("1", "2"), ...c("x")]],
    ["1/(2x)", [frac("1", "2x")]],
    ["2x/3", [frac("2x", "3")]],
    ["(x+1)/(x-1)", [frac("x+1", "x−1")]],
    ["(x+1)(x+2)/3", [frac("(x+1)(x+2)", "3")]],
    ["1+x/2", [...c("1+"), frac("x", "2")]],
    ["a/b/c", [frac([frac("a", "b")], "c")]],
    ["1/x^2", [frac("1", [...c("x"), sup("2")])]],
    ["1/n!", [frac("1", "n!")]],
    ["1/-2", [frac("1", "−2")]],
    ["1/sin(x)", [frac("1", "sin(x)")]],
    ["dy/dx", [frac("dy", "dx")]],
    ["2 1/3", [...c("2"), frac("1", "3")]],
    ["(1/2)x", [frac("1", "2"), ...c("x")]],
    ["(2 1/3)x", [...c("2"), frac("1", "3"), ...c("x")]],
    ["f(1/2)", [...c("f("), frac("1", "2"), ...c(")")]],
    ["(1/2)^2", [...c("("), frac("1", "2"), ...c(")"), sup("2")]],
    ["()/()", [frac("", "")]],
  ]);
});

describe("scripts", () => {
  cases([
    ["x^2", [...c("x"), sup("2")]],
    ["x^10y", [...c("x"), sup("10"), ...c("y")]],
    ["x^-1", [...c("x"), sup("−1")]],
    ["x^(2y)", [...c("x"), sup("2y")]],
    ["x^{2y}", [...c("x"), sup("2y")]],
    ["x_1^2", [...c("x"), bead(subsup, {}, { sub: c("1"), sup: c("2") })]],
    ["x^2_1", [...c("x"), bead(subsup, {}, { sub: c("1"), sup: c("2") })]],
    ["x^2^3", [...c("x"), sup([...c("2"), sup("3")])]],
    ["a_(n+1)", [...c("a"), sub("n+1")]],
    ["sin^2(x)", [...c("sin"), sup("2"), ...c("(x)")]],
    ["(x+1)^2", [...c("(x+1)"), sup("2")]],
  ]);
});

describe("structures", () => {
  cases([
    ["sqrt(x+1)", [root("x+1")]],
    ["2sqrt2", [...c("2"), root("2")]],
    ["root(3)(x)", [root("x", "3")]],
    [
      "sum_(i=1)^n i",
      [bead(sum, {}, { lower: c("i=1"), upper: c("n") }), ...c("i")],
    ],
    [
      "int_0^1 x/2 dx",
      [
        bead(integral, {}, { lower: c("0"), upper: c("1") }),
        frac("x", "2"),
        ...c("dx"),
      ],
    ],
    ["lim_(x->0) x", [bead(limit, {}, { lower: c("x→0") }), ...c("x")]],
    [
      "[[1,2],[3,x+1]]",
      [
        bead(
          matrix,
          {},
          {
            cells: [
              [{ entry: c("1") }, { entry: c("2") }],
              [{ entry: c("3") }, { entry: c("x+1") }],
            ],
          },
        ),
      ],
    ],
    [
      "{(x, if x>=0),(-x, if x<0):}",
      [
        bead(
          piecewise,
          { separator: "if" },
          {
            cases: [
              { value: c("x"), condition: c("x≥0") },
              { value: c("−x"), condition: c("x<0") },
            ],
          },
        ),
      ],
    ],
    [
      "{(x+y=1),(x-y=3):}",
      [
        bead(
          system,
          {},
          { equations: [{ equation: c("x+y=1") }, { equation: c("x−y=3") }] },
        ),
      ],
    ],
  ]);
});

test.each(["1/", "/2", "x^", "1//2"])("doesn't read whole: %s", (text) => {
  const { result, issues } = parsePlainText(text);
  expect(result).toBeUndefined();
  expect(issues).not.toEqual([]);
});

test.each([
  "(".repeat(2000),
  "(".repeat(2000) + "x" + ")".repeat(2000),
  "|".repeat(2000),
  "x^".repeat(300) + "x",
  "a/".repeat(2000) + "b",
  "x+".repeat(3000) + "x",
  "1/(".repeat(100) + "x" + ")".repeat(100),
])("reads long or deep text without throwing or hanging, %#", (text) => {
  // A hang fails by the test timeout. A tighter limit fails on busy machines.
  expect(() => parsePlainText(text)).not.toThrow();
});
