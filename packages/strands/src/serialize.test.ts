import { describe, expect, test } from "vitest";
import { bead, defineBeadType } from "./bead-type.js";
import {
  char,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  product,
  system,
} from "./bead-types.js";
import { chars } from "./chars.js";
import { serializeLatex, serializePlainText } from "./serialize.js";
import type { Bead, Strand } from "./strand.js";

const beadTypes = [
  char,
  fraction,
  subsup,
  radical,
  matrix,
  sum,
  product,
  integral,
  limit,
  piecewise,
  system,
];

const frac = (numerator: string | Strand, denominator: string | Strand) =>
  bead(
    fraction,
    {},
    {
      numerator: typeof numerator === "string" ? chars(numerator) : numerator,
      denominator:
        typeof denominator === "string" ? chars(denominator) : denominator,
    },
  );
const sup = (text: string | Strand) =>
  bead(subsup, {}, { sup: typeof text === "string" ? chars(text) : text });
const sub = (text: string) => bead(subsup, {}, { sub: chars(text) });
const sqrt = (text: string | Strand) =>
  bead(
    radical,
    {},
    { radicand: typeof text === "string" ? chars(text) : text },
  );
const grid = (rows: string[][]) =>
  bead(
    matrix,
    {},
    { cells: rows.map((row) => row.map((entry) => ({ entry: chars(entry) }))) },
  );

/** Strands of chars and beads, each string its chars. */
const strand = (...parts: (string | Bead)[]): Strand =>
  parts.flatMap((part) => (typeof part === "string" ? chars(part) : [part]));

describe("serializePlainText", () => {
  test.each<[string, Strand, string]>([
    ["chars as typed", strand("x+1"), "x+1"],
    ["the input's operators in ASCII", strand("2×3−4⋅5÷6"), "2*3-4*5/6"],
    ["relations in ASCII", strand("a≤b≥c≠d"), "a<=b>=c!=d"],
    ["a sign after an operator, spaced", strand("x+−2±1"), "x+ -2+-1"],
    ["Greek letters by name", strand("2θ"), "2 theta"],
    ["a name spaced from letters beside it", strand("πr"), "pi r"],
    ["infinity", strand("∞"), "oo"],
    ["a fraction of closed parts", strand(frac("1", "2")), "1/2"],
    [
      "parts that aren't closed in parentheses",
      strand(frac("x+1", "2")),
      "(x+1)/2",
    ],
    ["a product in a denominator", strand(frac("1", "2x")), "1/(2x)"],
    ["a decimal as closed", strand(frac("1.5", "2")), "1.5/2"],
    ["a bracketed part as closed", strand(frac("(x+1)", "2")), "(x+1)/2"],
    ["an empty slot", strand(frac("x", "")), "x/()"],
    [
      "a fraction a letter would stick to",
      strand(frac("1", "2"), "x"),
      "(1/2)x",
    ],
    ["a fraction after a letter", strand("x", frac("1", "2")), "x(1/2)"],
    [
      "a fraction beside loose operators",
      strand("y=", frac("x+1", "2"), "+3"),
      "y=(x+1)/2+3",
    ],
    ["a fraction in brackets", strand("(", frac("1", "2"), ")"), "(1/2)"],
    ["a fraction divided", strand("3÷", frac("1", "2")), "3/(1/2)"],
    ["a fraction with a script", strand(frac("1", "2"), sup("2")), "(1/2)^2"],
    ["a mixed number", strand("2", frac("1", "3")), "2 1/3"],
    [
      "a mixed number something sticks to",
      strand("12", frac("1", "3"), "x"),
      "(12 1/3)x",
    ],
    [
      "a digit before a fraction of letters",
      strand("2", frac("x", "3")),
      "2(x/3)",
    ],
    ["a superscript", strand("x", sup("2")), "x^2"],
    ["a superscript that isn't closed", strand("x", sup("2y")), "x^(2y)"],
    ["a negative superscript", strand("x", sup("−1")), "x^(-1)"],
    [
      "a fraction in a superscript",
      strand("x", sup([frac("1", "2")])),
      "x^(1/2)",
    ],
    [
      "a subscript and superscript",
      strand("x", bead(subsup, {}, { sub: chars("1"), sup: chars("2") })),
      "x_1^2",
    ],
    ["a script with a letter after it", strand("x", sup("2"), "y"), "x^2 y"],
    ["a subscript", strand("a", sub("n")), "a_n"],
    ["a square root", strand(sqrt("x+1")), "sqrt(x+1)"],
    [
      "a root with an index",
      strand(bead(radical, {}, { index: chars("3"), radicand: chars("x") })),
      "root(3)(x)",
    ],
    ["a root after a digit", strand("2", sqrt("x")), "2 sqrt(x)"],
    ["a fraction in a root", strand(sqrt([frac("1", "2")])), "sqrt(1/2)"],
    [
      "a matrix",
      strand(
        grid([
          ["a", "b"],
          ["c", "d"],
        ]),
      ),
      "[[a,b],[c,d]]",
    ],
    [
      "a sum",
      strand(bead(sum, {}, { lower: chars("i=1"), upper: chars("n") }), "i"),
      "sum_(i=1)^n i",
    ],
    [
      "a product",
      strand(
        bead(product, {}, { lower: chars("i=1"), upper: chars("n") }),
        "i",
      ),
      "prod_(i=1)^n i",
    ],
    ["a sum with no limits", strand(bead(sum), "x"), "sum x"],
    [
      "an integral",
      strand(
        bead(integral, {}, { lower: chars("a"), upper: chars("b") }),
        "xdx",
      ),
      "int_a^b xdx",
    ],
    [
      "a limit",
      strand(bead(limit, {}, { lower: chars("x→0") }), "f(x)"),
      "lim_(x->0)f(x)",
    ],
    [
      "a piecewise function with if",
      strand(
        bead(
          piecewise,
          { separator: "if" },
          {
            cases: [
              { value: chars("x"), condition: chars("x≥0") },
              { value: chars("−x"), condition: chars("x<0") },
            ],
          },
        ),
      ),
      "{(x, if x>=0),(-x, if x<0):}",
    ],
    [
      "a piecewise function with commas",
      strand(
        bead(
          piecewise,
          { separator: "," },
          { cases: [{ value: chars("1"), condition: chars("x>0") }] },
        ),
      ),
      "{(1, x>0):}",
    ],
    [
      "a piecewise function with an otherwise",
      strand(
        bead(
          piecewise,
          { separator: "if" },
          {
            cases: [{ value: chars("x"), condition: chars("x≥0") }],
            otherwise: chars("0"),
          },
        ),
      ),
      "{(x, if x>=0),(0, otherwise):}",
    ],
    [
      "a system",
      strand(
        bead(
          system,
          {},
          {
            equations: [
              { equation: chars("x+y=1") },
              { equation: chars("x−y=3") },
            ],
          },
        ),
      ),
      "{(x+y=1),(x-y=3):}",
    ],
  ])("%s", (_, written, expected) => {
    expect(serializePlainText(written, beadTypes)).toBe(expected);
  });

  test("throws for a bead of a bead type it isn't given", () => {
    expect(() => serializePlainText([frac("1", "2")], [char])).toThrow(
      'The bead type "fraction" isn\'t among the bead types.',
    );
  });

  test("writes a bead type's beads with its own serializer", () => {
    const star = defineBeadType({
      name: "star",
      serialize: {
        plainText: () => ({ text: "star", closed: true }),
        latex: () => "\\star",
      },
    });
    const written = strand("2", bead(star));
    expect(serializePlainText(written, [char, star])).toBe("2 star");
    expect(serializeLatex(written, [char, star])).toBe("2\\star");
  });
});

describe("serializeLatex", () => {
  test.each<[string, Strand, string]>([
    ["chars as typed", strand("x+1"), "x+1"],
    [
      "the input's operators as commands",
      strand("2×3−4⋅5÷6"),
      "2\\times3-4\\cdot5\\div6",
    ],
    ["relations as commands", strand("a≤b≠c"), "a\\le b\\ne c"],
    ["a command spaced from a letter after it", strand("πr"), "\\pi r"],
    ["LaTeX syntax escaped", strand("{50%}"), "\\{50\\%\\}"],
    ["a fraction", strand(frac("x+1", "2"), "x"), "\\frac{x+1}{2}x"],
    ["an empty slot", strand(frac("x", "")), "\\frac{x}{}"],
    [
      "scripts",
      strand("x", bead(subsup, {}, { sub: chars("1"), sup: chars("2") })),
      "x_{1}^{2}",
    ],
    ["a square root", strand(sqrt("x")), "\\sqrt{x}"],
    [
      "a root with an index",
      strand(bead(radical, {}, { index: chars("3"), radicand: chars("x") })),
      "\\sqrt[3]{x}",
    ],
    [
      "a matrix",
      strand(
        grid([
          ["a", "b"],
          ["c", "d"],
        ]),
      ),
      "\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}",
    ],
    [
      "a sum",
      strand(bead(sum, {}, { lower: chars("i=1"), upper: chars("n") }), "i"),
      "\\sum_{i=1}^{n}i",
    ],
    [
      "a product",
      strand(
        bead(product, {}, { lower: chars("i=1"), upper: chars("n") }),
        "i",
      ),
      "\\prod_{i=1}^{n}i",
    ],
    [
      "a limit",
      strand(bead(limit, {}, { lower: chars("x→0") }), "x"),
      "\\lim_{x\\to0}x",
    ],
    [
      "a piecewise function with if",
      strand(
        bead(
          piecewise,
          { separator: "if" },
          { cases: [{ value: chars("x"), condition: chars("x≥0") }] },
        ),
      ),
      "\\begin{cases}x & \\text{if }x\\ge0\\end{cases}",
    ],
    [
      "a piecewise function with an otherwise",
      strand(
        bead(
          piecewise,
          { separator: "if" },
          {
            cases: [{ value: chars("x"), condition: chars("x≥0") }],
            otherwise: chars("0"),
          },
        ),
      ),
      "\\begin{cases}x & \\text{if }x\\ge0\\\\0 & \\text{otherwise}\\end{cases}",
    ],
    [
      "a piecewise function with commas and an otherwise",
      strand(
        bead(
          piecewise,
          { separator: "," },
          {
            cases: [{ value: chars("x"), condition: chars("x≥0") }],
            otherwise: chars("0"),
          },
        ),
      ),
      "\\begin{cases}x, & x\\ge0\\\\0, & \\text{otherwise}\\end{cases}",
    ],
    [
      "a system",
      strand(
        bead(
          system,
          {},
          {
            equations: [{ equation: chars("x=1") }, { equation: chars("y=2") }],
          },
        ),
      ),
      "\\begin{cases}x=1\\\\y=2\\end{cases}",
    ],
    ["letters with no names given", strand("sinx"), "sinx"],
  ])("%s", (_, written, expected) => {
    expect(serializeLatex(written, beadTypes)).toBe(expected);
  });

  test.each<[string, Strand, string]>([
    ["a function LaTeX has a command for", strand("sinx"), "\\sin x"],
    ["a function in a run of letters", strand("2xsiny"), "2x\\sin y"],
    [
      "a function LaTeX has no command for",
      strand("lcm(a,b)"),
      "\\operatorname{lcm}(a,b)",
    ],
    ["a declared symbol", strand("2cost"), "2\\mathrm{cost}"],
    ["a one-letter function as a letter", strand("f(x)"), "f(x)"],
  ])("writes names: %s", (_, written, expected) => {
    const names = { functions: ["sin", "cos", "lcm", "f"], symbols: ["cost"] };
    expect(serializeLatex(written, beadTypes, { names })).toBe(expected);
  });
});
