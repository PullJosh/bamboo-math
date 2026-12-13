import {
  add,
  call,
  constants,
  derivative,
  functionDerivative,
  lambda,
  multiply,
  power,
  symbol,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

const x = symbol("x");
const y = symbol("y");
const f = symbol("f");

// No parselet reads a derivative yet, so these only check what's written.
describe("writing derivatives", () => {
  test.each<[string, Node, string]>([
    ["as an operator", derivative(power(x, 3), x), "[d/dx]x^{3}"],
    ["of a call", derivative(call(constants.ln, x), x), "[d/dx]ln(x)"],
    ["of a sum", derivative(add(x, 1), x), "[d/dx](x+1)"],
    ["of a symbol", derivative(y, x), "[d/dx]y"],
    ["second", derivative(power(x, 3), x, x), "[d^{2}/dx^{2}]x^{3}"],
    [
      "partial, mixed",
      withStyle(derivative(f, x, y), { partial: true }),
      "[∂^{2}/∂x∂y]f",
    ],
    [
      "as a fraction",
      withStyle(derivative(y, x), { notation: "fraction" }),
      "[dy/dx]",
    ],
    [
      "second, as a fraction",
      withStyle(derivative(y, x, x), { notation: "fraction" }),
      "[d^{2}y/dx^{2}]",
    ],
    [
      "as a fraction, in a product",
      multiply(2, y, withStyle(derivative(y, x), { notation: "fraction" })),
      "2y·[dy/dx]",
    ],
    [
      "as a fraction of a sum, as an operator",
      withStyle(derivative(add(x, y), x), { notation: "fraction" }),
      "[d/dx](x+y)",
    ],
    ["with primes", withStyle(derivative(y, x), { notation: "prime" }), "y′"],
    [
      "second, with primes",
      withStyle(derivative(y, x, x), { notation: "prime" }),
      "y′′",
    ],
    [
      "in a product",
      multiply(2, derivative(power(x, 3), x)),
      // A fraction after a number would read as a mixed number.
      "2·[d/dx]x^{3}",
    ],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test.each<[string, Node, string]>([
    ["with a prime", functionDerivative(f), "f′"],
    ["called", call(functionDerivative(f), power(x, 2)), "f′(x^{2})"],
    [
      "in a product",
      multiply(2, x, call(functionDerivative(f), power(x, 2))),
      "2xf′(x^{2})",
    ],
    ["second", functionDerivative(f, 2), "f′′"],
    [
      "with its order in parentheses",
      withStyle(functionDerivative(f, 4), { notation: "parenthesizedOrder" }),
      "f^{(4)}",
    ],
    ["of a known function", functionDerivative(constants.sin), "sin′"],
    ["of a lambda", functionDerivative(lambda([x], power(x, 2))), "(x↦x^{2})′"],
  ])("of a function: %s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
