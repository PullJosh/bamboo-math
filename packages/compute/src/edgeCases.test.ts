import {
  add,
  approximate,
  call,
  constants,
  decimal,
  divide,
  finiteSet,
  grouped,
  integer,
  interval,
  lambda,
  multiply,
  negate,
  plusMinus,
  power,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  vector,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  combineLikeTerms,
  expand,
  factor,
  simplifyArithmetic,
} from "./index.js";
import { factorUsing } from "./factor/index.js";
import { factorTrinomial } from "./factor/methods.js";
import { expectSameValue } from "./testing.js";

// Inputs outside the obvious cases, each with the outcome we decided on. An
// input that is left unchanged is a choice recorded here, not an accident.
// When an operation learns to handle one of these, update its row.

const sinX = call.bare(constants.sin, "x");
const x2 = power("x", 2);

const cases: [string, Node, (node: Node) => Node, string, string][] = [
  // Opaque parts are atoms, so they factor and combine like variables.
  [
    "a polynomial in sin x",
    add(power(sinX, 2), multiply.implicit(5, sinX), 6),
    factor,
    "(sin x + 2)(sin x + 3)",
    "factored",
  ],
  // Different quotients are different atoms, so there is no common factor.
  [
    "quotients by a variable",
    add(divide("x", "y"), divide(multiply.implicit(2, "x"), "y")),
    factor,
    "x / y + 2x / y",
    "unchanged",
  ],
  // Negative exponents aren't polynomials.
  [
    "negative exponents",
    add(power("x", -1), power("x", -2)),
    factor,
    "x^(-1) + x^(-2)",
    "unchanged",
  ],
  // A variable exponent is an atom: 2^(2x) isn't seen as (2^x)².
  [
    "an exponential difference",
    subtract(power(2, multiply.implicit(2, "x")), 9),
    factor,
    "2^(2x) - 9",
    "unchanged",
  ],
  [
    "not a difference of squares over the integers",
    subtract(x2, 2),
    factor,
    "x^2 - 2",
    "unchanged",
  ],
  // Approximate numbers are never treated as exact.
  [
    "approximate coefficients",
    add(multiply.implicit(approximate("2.0"), "x"), approximate("4.0")),
    factor,
    "2.0x + 4.0",
    "unchanged",
  ],
  [
    "approximate like terms",
    add(
      multiply.implicit(approximate("0.1"), "x"),
      multiply.implicit(approximate("0.2"), "x"),
    ),
    combineLikeTerms,
    "0.1x + 0.2x",
    "unchanged",
  ],
  [
    "decimal coefficients",
    add(multiply.implicit(decimal("0.5"), "x"), decimal("1.5")),
    factor,
    "0.5(x + 3)",
    "factored",
  ],
  [
    "a sixth power",
    subtract(power("x", 6), 1),
    factor,
    "(x - 1)(x^2 + x + 1)(x + 1)(x^2 - x + 1)",
    "factored",
  ],
  // Operations reach inside every kind of container.
  [
    "inside a vector",
    vector([subtract(x2, 9), add(multiply.implicit(2, "x"), 4)], "row"),
    factor,
    "[(x - 3)(x + 3), 2(x + 2)]",
    "factored",
  ],
  [
    "inside a lambda",
    lambda(["x"], subtract(x2, 9)),
    factor,
    "x ↦ (x - 3)(x + 3)",
    "factored",
  ],
  [
    "inside a set",
    finiteSet(subtract(x2, 9)),
    factor,
    "{(x - 3)(x + 3)}",
    "factored",
  ],
  [
    "inside an interval",
    interval("(", subtract(x2, 9), 0, ")"),
    factor,
    "((x - 3)(x + 3), 0)",
    "factored",
  ],
  [
    "inside plus-or-minus",
    plusMinus(subtract(x2, 9)),
    factor,
    "±(x - 3)(x + 3)",
    "factored",
  ],
  [
    "a square root as an atom",
    power(grouped(add("x", sqrt(2))), 2),
    expand,
    "x^2 + 2x · root(2, 2) + root(2, 2)^2",
    "expanded",
  ],
  [
    "a quotient's numerator",
    divide(multiply.implicit("x", grouped(add("x", 1))), grouped(add("x", 1))),
    expand,
    "(x^2 + x) / (x + 1)",
    "expanded",
  ],
  [
    "a negative power of a sum",
    power(grouped(add("x", 1)), -2),
    expand,
    "(x + 1)^(-2)",
    "unchanged",
  ],
  [
    "a fractional power of a sum",
    power(grouped(add("x", 1)), decimal("1.5")),
    expand,
    "(x + 1)^1.5",
    "unchanged",
  ],
  // Arithmetic leaves expressions with no value alone.
  ["0 to the 0", power(0, 0), simplifyArithmetic, "0^0", "unchanged"],
  ["dividing by 0", divide(1, 0), simplifyArithmetic, "1 / 0", "unchanged"],
  ["a negative power", power(2, -2), simplifyArithmetic, "1/4", "evaluated"],
  [
    "a large power",
    power(10, 30),
    simplifyArithmetic,
    "1000000000000000000000000000000",
    "evaluated",
  ],
  [
    "integers past the safe range",
    multiply(integer("123456789012345678901234567890"), 3),
    simplifyArithmetic,
    "370370367037037036703703703670",
    "evaluated",
  ],
  [
    "subscripted symbols",
    add(symbol("x", 1), symbol("x", 1), symbol("x", 2)),
    combineLikeTerms,
    "2x_1 + x_2",
    "combined",
  ],
  // A negative leading coefficient goes to the second factor.
  [
    "a trinomial with a negative leading coefficient",
    add(negate(multiply.implicit(2, x2)), multiply.implicit(7, "x"), -3),
    (node) => factorUsing([factorTrinomial], node),
    "(2x - 1)(-x + 3)",
    "factored",
  ],
];

describe("edge cases", () => {
  test.each(cases)("%s", (_name, input, operation, expected, outcome) => {
    const result = operation(input);
    expectSameValue(input, result);
    expect(toDebugString(result)).toBe(expected);
    if (outcome === "unchanged") expect(result).toBe(input);
    else expect(result).not.toBe(input);
  });
});
