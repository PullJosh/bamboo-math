import {
  abs,
  add,
  call,
  constants,
  decimal,
  divide,
  equals,
  fraction as fractionOf,
  grouped,
  identical,
  integer,
  mixed,
  multiply,
  negate,
  percent,
  power,
  rational,
  root,
  scientific,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  validate,
  tuple,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { chars } from "./fixtures/index.js";
import { defaultGrammarParselets } from "./fixtures/default-grammar-parselets.js";
import { bead } from "./bead-type.js";
import { fraction, radical, subsup } from "./bead-types.js";
import { parseStructs } from "./parse-structs.js";
import type { Strand } from "./strand.js";
import { writeStrand } from "./write-strand.js";

const x = symbol("x");
const a = symbol("a");

/** A strand as text: `[n/d]` for a fraction, `^{…}` and `_{…}` for scripts. */
function text(strand: Strand): string {
  return strand
    .map((b) => {
      const slot = (name: string) => {
        const contents = b.slots[name];
        return Array.isArray(contents) ? text(contents as Strand) : "";
      };
      switch (b.type) {
        case "char":
          return (b.properties as { value: string }).value;
        case "fraction":
          return `[${slot("numerator")}/${slot("denominator")}]`;
        case "subsup":
          return b.slots.sup ? `^{${slot("sup")}}` : `_{${slot("sub")}}`;
        case "radical":
          return b.slots.index
            ? `root{${slot("index")}}{${slot("radicand")}}`
            : `√{${slot("radicand")}}`;
        default:
          return `<${b.type}>`;
      }
    })
    .join("");
}

const written = (node: Node) => {
  const strand = writeStrand(node);
  return strand && text(strand);
};

describe("writeStrand", () => {
  test.each<[string, Node, string]>([
    ["an integer", integer(42), "42"],
    ["a negative integer", integer(-3), "−3"],
    ["a fraction", fractionOf(1, 3), "[1/3]"],
    ["a negative fraction", rational(-1, 2), "−[1/2]"],
    ["a fraction with its minus on top", fractionOf(-1, 2), "[−1/2]"],
    ["a fraction as written", fractionOf(2, 4), "[2/4]"],
    ["a decimal", decimal("0.50"), "0.50"],
    ["a negative decimal", decimal("-2.5"), "−2.5"],
    ["a decimal with no leading zero", decimal(".5"), ".5"],
    ["a decimal with a trailing point", decimal("30."), "30."],
    [
      "a decimal that can't be one",
      withStyle(rational(1, 3), { notation: "decimal" }),
      "[1/3]",
    ],
    ["a mixed number", mixed(3, 5, 8), "3[5/8]"],
    ["a negative mixed number", mixed(-3, 2, 4), "−3[2/4]"],
    ["a percent", percent("12.5"), "12.5%"],
    ["scientific notation", scientific("1.20", 3), "1.20×10^{3}"],
    ["a small number, scientific", scientific("1.2", -3), "1.2×10^{−3}"],
    ["π over 2", divide(constants.pi, 2), "[π/2]"],
    ["a number times π", multiply(rational(-1, 2), constants.pi), "−[1/2]π"],
    ["a sum, with a negative decimal", add(x, decimal("-0.50")), "x−0.50"],
    ["a sum, with a minus on top", add(x, fractionOf(-1, 2)), "x+[−1/2]"],
    [
      "a power of scientific notation",
      power(scientific("2", 3), 2),
      "(2×10^{3})^{2}",
    ],
    ["2 times 3", multiply(2, 3), "2·3"],
    ["a sum, with a negative term", add(x, negate(2)), "x−2"],
    ["a sum, with a negative number", add(x, integer(-2)), "x−2"],
    ["a difference of a sum", subtract(x, add(a, 1)), "x−(a+1)"],
    ["a sum with two differences", subtract(subtract(x, a), 1), "x−a−1"],
    ["a minus on a negative", subtract(3, -2), "3−−2"],
    [
      "a negation after a plus",
      add(x, withStyle(negate(a), { afterPlus: true })),
      "x+−a",
    ],
    ["a sum in a sum", add(x, grouped(add(a, 1))), "x+(a+1)"],
    ["a product of a sum", multiply(2, add(x, 1)), "2(x+1)"],
    ["a negated product", negate(multiply(2, x)), "−2x"],
    ["a power of a sum", power(add(x, 1), 2), "(x+1)^{2}"],
    ["a power of a negative", power(integer(-2), x), "(−2)^{x}"],
    ["a square root", sqrt(3), "√{3}"],
    ["a square root with its index", sqrt.showIndex(3), "root{2}{3}"],
    ["a cube root", root(x, 3), "root{3}{x}"],
    ["a subscript", symbol("a", 1), "a_{1}"],
    ["an absolute value", abs(x), "|x|"],
    ["a call", call(constants.sin, x), "sin(x)"],
    ["a call without parentheses", call.bare(constants.sin, x), "sinx"],
    [
      "a call of a sum without parentheses",
      call.bare(constants.sin, add(x, 1)),
      "sin(x+1)",
    ],
    [
      "a call without parentheses times a factor",
      multiply(call.bare(constants.sin, x), a),
      "sinx·a",
    ],
    [
      "a power of a call without parentheses",
      power(call.bare(constants.sin, x), 2),
      "(sinx)^{2}",
    ],
    ["a logarithm with a base", call(constants.log, 8, 2), "log_{2}(8)"],
    [
      "a logarithm with a base, without parentheses",
      call.bare(constants.log, x, 2),
      "log_{2}x",
    ],
    ["a point", tuple(1, fractionOf(1, 2)), "(1,[1/2])"],
    ["a bare list", tuple.bare(1, fractionOf(1, 2)), "1,[1/2]"],
    ["a list of points", tuple.bare(tuple(1, 2), tuple(3, 4)), "(1,2),(3,4)"],
    ["a list in a list", tuple.bare(tuple.bare(1, 2), 3), "(1,2),3"],
    [
      "a tuple in square brackets",
      withStyle(tuple(1, 2, 3), { brackets: "square" }),
      "[1,2,3]",
    ],
    ["a point in brackets", grouped(tuple(1, 2)), "((1,2))"],
    ["a node in brackets", grouped(x), "(x)"],
    ["a node in two pairs of brackets", grouped(grouped(x)), "((x))"],
    ["square brackets", multiply(2, grouped(add(x, 1), "square")), "2[x+1]"],
    // Braces would read back as a set, so curly brackets are written round.
    ["curly inside square", grouped(grouped(x, "curly"), "square"), "[(x)]"],
    [
      "a tuple in curly brackets",
      withStyle(tuple(1, 2), { brackets: "curly" }),
      "(1,2)",
    ],
    ["a product with times", multiply.times(2, x), "2×x"],
    ["a product with dots", multiply.dot(x, a, 2), "x·a·2"],
    ["an implicit product of numbers", multiply.implicit(2, 3), "2·3"],
    ["a product of a sum, with times", multiply.times(add(x, 1), 2), "(x+1)×2"],
    ["a quotient with an obelus", divide.obelus(6, 3), "6÷3"],
    ["an obelus of a sum", divide.obelus(add(x, 1), 2), "(x+1)÷2"],
    [
      "an obelus of a quotient",
      divide.obelus(6, divide.obelus(3, 2)),
      "6÷(3÷2)",
    ],
    ["a product inside an obelus", divide.obelus(multiply(2, x), 3), "2x÷3"],
    ["a power of an obelus", power(divide.obelus(6, 3), 2), "(6÷3)^{2}"],
    ["a slash, as a fraction bar", divide.slash(1, x), "[1/x]"],
    ["an absolute value as a function", abs.function(x), "abs(x)"],
    [
      "a power on a function's name",
      power.onFunction(call(constants.sin, x), 2),
      "sin^{2}(x)",
    ],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test("nothing for what it can't write", () => {
    expect(writeStrand(constants.reals)).toBe(undefined);
    expect(writeStrand(add(x, constants.integers))).toBe(undefined);
  });

  test.each<[string, Strand]>([
    ["x+1", chars("x+1")],
    ["2(x+1)", chars("2(x+1)")],
    ["x−(a+1)", chars("x−(a+1)")],
    ["−2x", chars("−2x")],
    ["(x+1)²", [...chars("(x+1)"), bead(subsup, {}, { sup: chars("2") })]],
    ["sin(x)", chars("sin(x)")],
    ["|x−1|", chars("|x−1|")],
    [
      "π/2",
      [bead(fraction, {}, { numerator: chars("π"), denominator: chars("2") })],
    ],
  ])("reads back as what it was written from: %s", (_, typed) => {
    const node = parseStructs(typed, defaultGrammarParselets, {}).result!;
    const strand = writeStrand(node)!;
    const back = parseStructs(strand, defaultGrammarParselets, {}).result!;
    expect(validate(node)).toEqual([]);
    expect(validate(back)).toEqual([]);
    expect(equals(back, node), toDebugString(back)).toBe(true);
  });

  // The spellings compute's `evaluateExact` writes exact numbers in.
  const pi = constants.pi;
  test.each<[string, Node]>([
    ["−π/2", negate(divide(pi, 2))],
    ["2√2", multiply(2, sqrt(integer(2)))],
    ["√2/2", divide(sqrt(integer(2)), 2)],
    ["1 + √2", add(1, sqrt(integer(2)))],
    ["−1 − 2√3/9", add(-1, negate(divide(multiply(2, sqrt(integer(3))), 9)))],
    ["π√2/4", divide(multiply(pi, sqrt(integer(2))), 4)],
    ["3/(2π)", divide(3, multiply(2, pi))],
    ["π²/4", divide(power(pi, integer(2)), 4)],
    ["2 + √3 + π", add(2, sqrt(integer(3)), pi)],
    ["−3π/2", negate(divide(multiply(3, pi), 2))],
  ])("writes the exact number %s so it reads back equal", (_, node) => {
    const back = parseStructs(
      writeStrand(node)!,
      defaultGrammarParselets,
      {},
    ).result!;
    expect(validate(node)).toEqual([]);
    expect(equals(back, node), toDebugString(back)).toBe(true);
  });

  test.each<[string, Node]>([
    ["curly grouping", multiply(2, grouped(add(x, 1), "curly"))],
    [
      "a tuple in curly brackets",
      withStyle(tuple(1, x), { brackets: "curly" }),
    ],
  ])("writes %s so it reads back as the same value", (_, node) => {
    const back = parseStructs(
      writeStrand(node)!,
      defaultGrammarParselets,
      {},
    ).result!;
    expect(equals(back, node), toDebugString(back)).toBe(true);
  });

  test.each<[string, Strand]>([
    ["((x))", chars("((x))")],
    ["2[(x+1)]", chars("2[(x+1)]")],
    ["([x])²", [...chars("([x])"), bead(subsup, {}, { sup: chars("2") })]],
  ])("writes back every pair of brackets in %s", (_, typed) => {
    const node = parseStructs(typed, defaultGrammarParselets, {}).result!;
    expect(written(node)).toBe(text(typed));
  });

  const over = (numerator: string, denominator: string) =>
    bead(
      fraction,
      {},
      { numerator: chars(numerator), denominator: chars(denominator) },
    );

  // A number's style is written too, so it reads back as written: identical,
  // not only equal.
  test.each<[string, Strand]>([
    ["0.50", chars("0.50")],
    [".5", chars(".5")],
    ["30.", chars("30.")],
    ["−0.50", chars("−0.50")],
    ["1+0.50x", chars("1+0.50x")],
    ["x−2.5", chars("x−2.5")],
    ["2/4", [over("2", "4")]],
    ["(−1)/2", [over("−1", "2")]],
    ["3 2/4", [...chars("3"), over("2", "4")]],
    ["−3 5/8", [...chars("−3"), over("5", "8")]],
    ["2×x", chars("2×x")],
    ["x·y·z", chars("x·y·z")],
    ["6÷3", chars("6÷3")],
    ["(x+1)÷2", chars("(x+1)÷2")],
    [
      "sin²(x)",
      [...chars("sin"), bead(subsup, {}, { sup: chars("2") }), ...chars("(x)")],
    ],
    ["(1,2)", chars("(1,2)")],
    ["1,2", chars("1,2")],
    ["[1,2,3]", chars("[1,2,3]")],
    ["((1,2))", chars("((1,2))")],
    ["(1,2),3", chars("(1,2),3")],
    ["sinx", chars("sinx")],
    ["sin(x)", chars("sin(x)")],
    [
      "log₂(8)",
      [...chars("log"), bead(subsup, {}, { sub: chars("2") }), ...chars("(8)")],
    ],
    [
      "log₂x",
      [...chars("log"), bead(subsup, {}, { sub: chars("2") }), ...chars("x")],
    ],
    ["2sinx", chars("2sinx")],
    ["sinx·a", chars("sinx·a")],
    ["a+b−c", chars("a+b−c")],
    ["a+−b", chars("a+−b")],
    ["3−−2", chars("3−−2")],
    ["a±b", chars("a±b")],
    ["a+b±c−d", chars("a+b±c−d")],
    ["±x", chars("±x")],
    ["±√2", [...chars("±"), bead(radical, {}, { radicand: chars("2") })]],
    ["±2x", chars("±2x")],
    ["1±±2", chars("1±±2")],
    ["(a±b)c", chars("(a±b)c")],
    ["a−(b+c)", chars("a−(b+c)")],
    ["(a+b)−c", chars("(a+b)−c")],
    ["√x", [bead(radical, {}, { radicand: chars("x") })]],
    ["²√x", [bead(radical, {}, { radicand: chars("x"), index: chars("2") })]],
    ["∛x", [bead(radical, {}, { radicand: chars("x"), index: chars("3") })]],
  ])("reads back exactly as written: %s", (_, typed) => {
    const node = parseStructs(typed, defaultGrammarParselets, {}).result!;
    const strand = writeStrand(node)!;
    const back = parseStructs(strand, defaultGrammarParselets, {}).result!;
    expect(validate(node)).toEqual([]);
    expect(validate(back)).toEqual([]);
    expect(identical(back, node), toDebugString(back)).toBe(true);
  });
});
