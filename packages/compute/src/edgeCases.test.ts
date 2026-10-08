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
  factorAc,
  simplifyArithmetic,
  type Computation,
} from "./index.js";
import { expectValidTrace } from "./testing.js";

// Inputs outside the obvious cases, each with the outcome we decided on. An
// input that is left unchanged is a choice recorded here, not an accident.
// When an operation learns to handle one of these, update its row.

const sinX = call.bare(constants.sin, "x");
const x2 = power("x", 2);

const cases: [string, () => Computation, string, string][] = [
  // Opaque parts are atoms, so they factor and combine like variables.
  [
    "a polynomial in sin x",
    () => factor(add(power(sinX, 2), multiply.implicit(5, sinX), 6)),
    "(sin x + 2)(sin x + 3)",
    "factored",
  ],
  // Different quotients are different atoms, so there is no common factor.
  [
    "quotients by a variable",
    () => factor(add(divide("x", "y"), divide(multiply.implicit(2, "x"), "y"))),
    "x / y + 2x / y",
    "unchanged",
  ],
  // Negative exponents aren't polynomials.
  [
    "negative exponents",
    () => factor(add(power("x", -1), power("x", -2))),
    "x^(-1) + x^(-2)",
    "unchanged",
  ],
  // A variable exponent is an atom: 2^(2x) isn't seen as (2^x)².
  [
    "an exponential difference",
    () => factor(subtract(power(2, multiply.implicit(2, "x")), 9)),
    "2^(2x) - 9",
    "unchanged",
  ],
  [
    "not a difference of squares over the integers",
    () => factor(subtract(x2, 2)),
    "x^2 - 2",
    "unchanged",
  ],
  // Approximate numbers are never treated as exact.
  [
    "approximate coefficients",
    () =>
      factor(
        add(multiply.implicit(approximate("2.0"), "x"), approximate("4.0")),
      ),
    "2.0x + 4.0",
    "unchanged",
  ],
  [
    "approximate like terms",
    () =>
      combineLikeTerms(
        add(
          multiply.implicit(approximate("0.1"), "x"),
          multiply.implicit(approximate("0.2"), "x"),
        ),
      ),
    "0.1x + 0.2x",
    "unchanged",
  ],
  [
    "decimal coefficients",
    () => factor(add(multiply.implicit(decimal("0.5"), "x"), decimal("1.5"))),
    "0.5(x + 3)",
    "factored",
  ],
  [
    "a sixth power",
    () => factor(subtract(power("x", 6), 1)),
    "(x - 1)(x^2 + x + 1)(x + 1)(x^2 - x + 1)",
    "factored",
  ],
  // Operations reach inside every kind of container.
  [
    "inside a vector",
    () => factor(vector([subtract(x2, 9), add(multiply.implicit(2, "x"), 4)])),
    "[(x - 3)(x + 3), 2(x + 2)]",
    "factored",
  ],
  [
    "inside a lambda",
    () => factor(lambda(["x"], subtract(x2, 9))),
    "x ↦ (x - 3)(x + 3)",
    "factored",
  ],
  [
    "inside a set",
    () => factor(finiteSet(subtract(x2, 9))),
    "{(x - 3)(x + 3)}",
    "factored",
  ],
  [
    "inside an interval",
    () => factor(interval("(", subtract(x2, 9), 0, ")")),
    "((x - 3)(x + 3), 0)",
    "factored",
  ],
  [
    "inside plus-or-minus",
    () => factor(plusMinus(subtract(x2, 9))),
    "±(x - 3)(x + 3)",
    "factored",
  ],
  [
    "a square root as an atom",
    () => expand(power(grouped(add("x", sqrt(2))), 2)),
    "x^2 + 2xroot(2, 2) + root(2, 2)^2",
    "expanded",
  ],
  [
    "a quotient's numerator",
    () =>
      expand(
        divide(
          multiply.implicit("x", grouped(add("x", 1))),
          grouped(add("x", 1)),
        ),
      ),
    "(x^2 + x) / (x + 1)",
    "expanded",
  ],
  [
    "a negative power of a sum",
    () => expand(power(grouped(add("x", 1)), -2)),
    "(x + 1)^(-2)",
    "unchanged",
  ],
  [
    "a fractional power of a sum",
    () => expand(power(grouped(add("x", 1)), decimal("1.5"))),
    "(x + 1)^1.5",
    "unchanged",
  ],
  // Arithmetic leaves expressions with no value alone.
  ["0 to the 0", () => simplifyArithmetic(power(0, 0)), "0^0", "unchanged"],
  [
    "dividing by 0",
    () => simplifyArithmetic(divide(1, 0)),
    "1 / 0",
    "unchanged",
  ],
  [
    "a negative power",
    () => simplifyArithmetic(power(2, -2)),
    "1/4",
    "evaluated",
  ],
  [
    "a large power",
    () => simplifyArithmetic(power(10, 30)),
    "1000000000000000000000000000000",
    "evaluated",
  ],
  [
    "integers past the safe range",
    () =>
      simplifyArithmetic(
        multiply(integer("123456789012345678901234567890"), 3),
      ),
    "370370367037037036703703703670",
    "evaluated",
  ],
  [
    "subscripted symbols",
    () => combineLikeTerms(add(symbol("x", 1), symbol("x", 1), symbol("x", 2))),
    "2x_1 + x_2",
    "combined",
  ],
  // The AC method works for a leading coefficient of 1 too.
  [
    "the AC method with a = 1",
    () => factorAc(add(x2, multiply.implicit(5, "x"), 6)),
    "(x + 2)(x + 3)",
    "factored",
  ],
];

describe("edge cases", () => {
  test.each(cases)("%s", (_name, run, expected, outcome) => {
    const computation = run();
    expectValidTrace(computation);
    expect(toDebugString(computation.result)).toBe(expected);
    if (outcome === "unchanged") expect(computation.steps).toEqual([]);
    else expect(computation.steps.length).toBeGreaterThan(0);
  });
});

test("an input with nothing to do comes back as the same node", () => {
  const node: Node = add(power("x", -1), power("x", -2));
  expect(factor(node).result).toBe(node);
});
