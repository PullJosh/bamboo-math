import { describe, expect, test } from "vitest";
import {
  bead,
  chars,
  defaultGrammar,
  fraction,
  integral,
  limit,
  matrix,
  parseStructs,
  piecewise,
  radical,
  resolveGrammar,
  subsup,
  product,
  sum,
  system,
  type Strand,
} from "@bamboo-math/strands";
import {
  abs,
  add,
  call,
  constants,
  divide,
  eq,
  finiteSet,
  fraction as rationalFraction,
  grouped,
  integer,
  matrix as matrixNode,
  mixed,
  multiply,
  power,
  root,
  sqrt,
  negate,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { parseLatex } from "./index.js";

const parsed = (latex: string) => parseLatex(latex);

/** The beads a piece of LaTeX writes, or nothing if it has issues. */
const beadsOf = (latex: string) => parsed(latex).result;

describe("symbols", () => {
  test.each<[string, Strand]>([
    ["x", chars("x")],
    ["2x+1", chars("2x+1")],
    ["  2 x  +  1 % a comment", chars("2x+1")],
    ["a-b", chars("a−b")],
    ["2\\times3", chars("2×3")],
    ["2\\cdot3", chars("2⋅3")],
    ["2*3", chars("2*3")],
    ["x\\le\\pi", chars("x≤π")],
    ["\\theta\\ne\\Omega", chars("θ≠Ω")],
    ["\\left(x\\right)", chars("(x)")],
    ["\\left\\{1,2\\right\\}", chars("{1,2}")],
    ["\\lvert x\\rvert", chars("|x|")],
    ["f'", chars("f′")],
    ["\\sin x", chars("sinx")],
    ["\\operatorname{sin}x", chars("sinx")],
    ["\\infty", chars("∞")],
    ["a\\,b\\quad c", chars("abc")],
  ])("%s", (latex, expected) => {
    expect(beadsOf(latex)).toEqual(expected);
  });

  test("symbols can be added", () => {
    const { result } = parseLatex("90\\degree*2", {
      symbols: { "\\degree": "°", "*": "⋅" },
    });
    expect(result).toEqual(chars("90°⋅2"));
  });
});

describe("structure", () => {
  const half = bead(
    fraction,
    {},
    { numerator: chars("1"), denominator: chars("2") },
  );
  test.each<[string, Strand]>([
    ["{x+1}", chars("x+1")],
    ["\\frac{1}{2}", [half]],
    ["\\frac12", [half]],
    [
      "\\dfrac{x+1}{2}",
      [
        bead(
          fraction,
          {},
          { numerator: chars("x+1"), denominator: chars("2") },
        ),
      ],
    ],
    [
      "\\frac{}{2}",
      [bead(fraction, {}, { numerator: [], denominator: chars("2") })],
    ],
    ["3\\frac12", [...chars("3"), half]],
    ["\\sqrt{x}", [bead(radical, {}, { radicand: chars("x") })]],
    ["\\sqrt2", [bead(radical, {}, { radicand: chars("2") })]],
    [
      "\\sqrt[3]{x}",
      [bead(radical, {}, { index: chars("3"), radicand: chars("x") })],
    ],
    ["x^2", [...chars("x"), bead(subsup, {}, { sup: chars("2") })]],
    [
      "x^23",
      [...chars("x"), bead(subsup, {}, { sup: chars("2") }), ...chars("3")],
    ],
    ["x^{23}", [...chars("x"), bead(subsup, {}, { sup: chars("23") })]],
    ["x^\\pi", [...chars("x"), bead(subsup, {}, { sup: chars("π") })]],
    [
      "x_1^2",
      [...chars("x"), bead(subsup, {}, { sub: chars("1"), sup: chars("2") })],
    ],
    [
      "x^2_1",
      [...chars("x"), bead(subsup, {}, { sub: chars("1"), sup: chars("2") })],
    ],
    ["x^{}", [...chars("x"), bead(subsup, {}, { sup: [] })]],
    [
      "\\sin^2x",
      [...chars("sin"), bead(subsup, {}, { sup: chars("2") }), ...chars("x")],
    ],
    ["e^{\\frac12}", [...chars("e"), bead(subsup, {}, { sup: [half] })]],
    [
      "\\sum_{i=1}^{n}i",
      [
        bead(sum, {}, { lower: chars("i=1"), upper: chars("n") }),
        ...chars("i"),
      ],
    ],
    [
      "\\int_0^1x\\,\\mathrm{d}x",
      [
        bead(integral, {}, { lower: chars("0"), upper: chars("1") }),
        ...chars("xdx"),
      ],
    ],
    ["\\lim_{x\\to0}", [bead(limit, {}, { lower: chars("x→0") })]],
    ["\\sum", [bead(sum)]],
    [
      "\\prod_{i=1}^{n}i",
      [
        bead(product, {}, { lower: chars("i=1"), upper: chars("n") }),
        ...chars("i"),
      ],
    ],
  ])("%s", (latex, expected) => {
    expect(beadsOf(latex)).toEqual(expected);
  });
});

describe("environments", () => {
  const cell = (text: string) => ({ entry: chars(text) });
  test.each<[string, Strand]>([
    [
      "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}",
      [
        bead(
          matrix,
          {},
          {
            cells: [
              [cell("1"), cell("2")],
              [cell("3"), cell("4")],
            ],
          },
        ),
      ],
    ],
    [
      "\\begin{bmatrix} a \\\\ b \\\\ \\end{bmatrix}",
      [bead(matrix, {}, { cells: [[cell("a")], [cell("b")]] })],
    ],
    [
      "\\begin{matrix}&\\end{matrix}",
      [bead(matrix, {}, { cells: [[cell(""), cell("")]] })],
    ],
    [
      "\\begin{cases}x+y=2\\\\x-y=0\\end{cases}",
      [
        bead(
          system,
          {},
          {
            equations: [
              { equation: chars("x+y=2") },
              { equation: chars("x−y=0") },
            ],
          },
        ),
      ],
    ],
    [
      "\\begin{cases}x, & x>0\\\\0, & x\\le0\\end{cases}",
      [
        bead(
          piecewise,
          { separator: "," },
          {
            cases: [
              { value: chars("x"), condition: chars("x>0") },
              { value: chars("0"), condition: chars("x≤0") },
            ],
          },
        ),
      ],
    ],
    [
      "\\begin{cases}1 & \\text{if } x>0\\\\0 & \\text{if } x\\le0\\end{cases}",
      [
        bead(
          piecewise,
          { separator: "if" },
          {
            cases: [
              { value: chars("1"), condition: chars("x>0") },
              { value: chars("0"), condition: chars("x≤0") },
            ],
          },
        ),
      ],
    ],
    [
      "\\begin{cases}1 & x>0\\\\0 & x\\le0\\end{cases}",
      [
        bead(
          piecewise,
          { separator: "space" },
          {
            cases: [
              { value: chars("1"), condition: chars("x>0") },
              { value: chars("0"), condition: chars("x≤0") },
            ],
          },
        ),
      ],
    ],
    [
      "\\begin{cases}1 & \\text{if } x>0\\\\0 & \\text{otherwise}\\end{cases}",
      [
        bead(
          piecewise,
          { separator: "if" },
          {
            cases: [{ value: chars("1"), condition: chars("x>0") }],
            otherwise: chars("0"),
          },
        ),
      ],
    ],
    [
      "\\begin{cases}1, & x>0\\\\0, & \\text{ otherwise}.\\end{cases}",
      [
        bead(
          piecewise,
          { separator: "," },
          {
            cases: [{ value: chars("1"), condition: chars("x>0") }],
            otherwise: chars("0"),
          },
        ),
      ],
    ],
    [
      "\\begin{cases}1 & x>0\\\\0 & \\text{else}\\\\\\end{cases}",
      [
        bead(
          piecewise,
          { separator: "space" },
          {
            cases: [{ value: chars("1"), condition: chars("x>0") }],
            otherwise: chars("0"),
          },
        ),
      ],
    ],
    [
      "\\begin{cases}1 & x>0\\\\0 & \\text{elsewhere}\\end{cases}",
      [
        bead(
          piecewise,
          { separator: "space" },
          {
            cases: [{ value: chars("1"), condition: chars("x>0") }],
            otherwise: chars("0"),
          },
        ),
      ],
    ],
    [
      "\\begin{cases}1, & \\text{if } x>0\\\\0, & \\text{if } x\\le0\\end{cases}",
      [
        bead(
          piecewise,
          { separator: "if" },
          {
            cases: [
              { value: chars("1"), condition: chars("x>0") },
              { value: chars("0"), condition: chars("x≤0") },
            ],
          },
        ),
      ],
    ],
  ])("%s", (latex, expected) => {
    expect(beadsOf(latex)).toEqual(expected);
  });
});

describe("issues", () => {
  test.each<[string, string]>([
    ["", "empty"],
    ["{x", "unmatchedBracket"],
    ["x}", "unmatchedBracket"],
    ["\\frac{1}", "missingOperand"],
    ["\\frac{1}{", "unmatchedBracket"],
    ["\\sqrt[3{x}", "unmatchedBracket"],
    ["x^", "missingOperand"],
    ["x^2^3", "doubleScript"],
    ["x_1_2", "doubleScript"],
    ["\\text{hi}", "unsupported"],
    ["\\mathbb{R}", "unsupported"],
    ["\\begin{align}x\\end{align}", "unsupported"],
    ["\\begin{pmatrix}1&2\\\\3\\end{pmatrix}", "raggedRows"],
    ["\\begin{pmatrix}1\\end{bmatrix}", "unmatchedBracket"],
    ["\\begin{pmatrix}1", "unmatchedBracket"],
    [
      "\\begin{cases}0 & \\text{otherwise}\\\\1 & x>0\\end{cases}",
      "unsupported",
    ],
    ["\\begin{cases}0 & \\text{otherwise}\\end{cases}", "unsupported"],
    [
      "\\begin{cases}\\text{otherwise} & 0\\\\1 & x>0\\end{cases}",
      "unsupported",
    ],
    [
      "\\begin{cases}1 & x>0\\\\0 & x\\text{otherwise}\\end{cases}",
      "unsupported",
    ],
    ["\\begin{pmatrix}\\text{otherwise}\\end{pmatrix}", "unsupported"],
    ["x&y", "unexpected"],
  ])("%s is %s", (latex, kind) => {
    const { result, issues } = parsed(latex);
    expect(result).toBeUndefined();
    expect(issues[0]?.kind).toBe(kind);
  });

  test("an issue's range maps back to the text", () => {
    const latex = "x+\\text{hi}";
    const { issues } = parseLatex(latex);
    expect(issues[0]!.range).toEqual({ path: [], start: 2, end: 7 });
  });
});

describe("chained into structs", () => {
  const x = symbol("x");
  const structsOf = (latex: string) =>
    parseStructs(
      beadsOf(latex)!,
      resolveGrammar([defaultGrammar()]).parselets,
      {},
    ).result;

  test.each<[string, Node]>([
    ["2x+1", add(multiply.implicit(integer(2), x), integer(1))],
    ["a-b", add(symbol("a"), negate(symbol("b")))],
    ["a+b-c", add(symbol("a"), symbol("b"), negate(symbol("c")))],
    ["3-2", add(integer(3), integer(-2))],
    ["\\frac{1}{2}", rationalFraction(1, 2)],
    ["\\frac{x+1}{2}", divide(add(x, integer(1)), integer(2))],
    ["3\\frac{5}{8}", mixed(3, 5, 8)],
    ["\\sqrt{x}", sqrt(x)],
    ["\\sqrt[3]{x}", root(x, integer(3))],
    ["x^{10}", power(x, integer(10))],
    ["x_1^2", power(symbol("x", integer(1)), integer(2))],
    ["\\left(x+1\\right)^2", power(grouped(add(x, integer(1))), integer(2))],
    ["\\sin^2x", power.onFunction(call.bare(constants.sin, x), integer(2))],
    ["\\log_2x", call.bare(constants.log, x, integer(2))],
    ["\\left|x\\right|", abs(x)],
    ["\\{1,2\\}", finiteSet(integer(1), integer(2))],
    ["x=\\pi", eq(x, constants.pi)],
    [
      "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}",
      matrixNode([
        [integer(1), integer(2)],
        [integer(3), integer(4)],
      ]),
    ],
  ])("%s", (latex, expected) => {
    expect(structsOf(latex)).toEqual(expected);
  });
});
