import {
  add,
  chain,
  constants,
  eq,
  gt,
  decimal,
  divide,
  fraction as fractionOf,
  grouped,
  integer,
  multiply,
  negate,
  rational,
  subtract,
  symbol,
  tuple,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { bead } from "../../bead-type.js";
import { subsup } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { Strand } from "../../strand.js";
import { written, expectReadsBackExactly } from "../../fixtures/written.js";

const x = symbol("x");
const a = symbol("a");

describe("writing infix operators", () => {
  test.each<[string, Node, string]>([
    ["a number times π", multiply(rational(-1, 2), constants.pi), "−[1/2]π"],
    ["a sum, with a negative decimal", add(x, decimal("-0.50")), "x−0.50"],
    ["a sum, with a minus on top", add(x, fractionOf(-1, 2)), "x+[−1/2]"],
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
    ["a bare list", tuple.bare(1, fractionOf(1, 2)), "1,[1/2]"],
    ["a list of points", tuple.bare(tuple(1, 2), tuple(3, 4)), "(1,2),(3,4)"],
    ["a list in a list", tuple.bare(tuple.bare(1, 2), 3), "(1,2),3"],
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
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  // Its style is written too, so it reads back identical, not only equal.
  test.each<[string, Strand]>([
    ["1+0.50x", chars("1+0.50x")],
    ["x−2.5", chars("x−2.5")],
    ["2×x", chars("2×x")],
    ["x·y·z", chars("x·y·z")],
    ["6÷3", chars("6÷3")],
    ["(x+1)÷2", chars("(x+1)÷2")],
    ["1,2", chars("1,2")],
    ["(1,2),3", chars("(1,2),3")],
    ["2sinx", chars("2sinx")],
    ["sinx·a", chars("sinx·a")],
    ["a+b−c", chars("a+b−c")],
    ["a+−b", chars("a+−b")],
    ["3−−2", chars("3−−2")],
    ["a±b", chars("a±b")],
    ["a+b±c−d", chars("a+b±c−d")],
    ["1±±2", chars("1±±2")],
    ["(a±b)c", chars("(a±b)c")],
    ["a−(b+c)", chars("a−(b+c)")],
    ["(a+b)−c", chars("(a+b)−c")],
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });

  test.each<[string, Node, string]>([
    ["an equation", eq(add(x, 1), 3), "x+1=3"],
    ["each sign", chain(1, "lt", x, "le", 3), "1<x≤3"],
    ["not equal, at least", chain(x, "ne", 0, "ge", a), "x≠0≥a"],
    ["a greater-than", gt(x, 0), "x>0"],
    ["a relation in a relation", eq(eq(x, 1), a), "(x=1)=a"],
    ["a list in a relation", eq(tuple.bare(1, 2), a), "(1,2)=a"],
  ])("relations: %s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test.each<[string, Strand]>([
    ["x+1=3", chars("x+1=3")],
    ["1<x≤3", chars("1<x≤3")],
    ["2x≠0", chars("2x≠0")],
    ["y≥x^2", [...chars("y≥x"), bead(subsup, {}, { sup: chars("2") })]],
    ["(x=1)=a", chars("(x=1)=a")],
  ])("relations read back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});
