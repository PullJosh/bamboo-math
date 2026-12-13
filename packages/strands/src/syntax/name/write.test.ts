import {
  add,
  call,
  constants,
  multiply,
  power,
  symbol,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { chars } from "../../chars.js";
import { bead } from "../../bead-type.js";
import { subsup } from "../../bead-types.js";
import type { Strand } from "../../strand.js";
import { written, expectReadsBackExactly } from "../../fixtures/written.js";

const x = symbol("x");
const a = symbol("a");

describe("writing names and calls", () => {
  test.each<[string, Node, string]>([
    ["a subscript", symbol("a", 1), "a_{1}"],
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
    [
      "a power on a function's name",
      power.onFunction(call(constants.sin, x), 2),
      "sin^{2}(x)",
    ],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  // Its style is written too, so it reads back identical, not only equal.
  test.each<[string, Strand]>([
    [
      "sin²(x)",
      [...chars("sin"), bead(subsup, {}, { sup: chars("2") }), ...chars("(x)")],
    ],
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
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});

describe("writing constants", () => {
  test.each<[string, Node, string]>([
    ["i", multiply(2, constants.i), "2i"],
    ["the reals", constants.reals, "ℝ"],
    ["the complex numbers", constants.complexes, "ℂ"],
    ["the rationals", constants.rationals, "ℚ"],
    ["the integers", constants.integers, "ℤ"],
    ["the naturals", constants.naturals, "ℕ"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test("i reads back exactly as written", () => {
    expectReadsBackExactly(chars("3+2i"));
  });
});
