import {
  abs,
  sign,
  add,
  call,
  constants,
  derivative,
  divide,
  eq,
  factorial,
  functionDerivative,
  integer,
  lambda,
  limit,
  multiply,
  negate,
  power,
  product,
  sqrt,
  subtract,
  summation,
  symbol,
  toDebugString,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { compileFloat } from "./float.js";
import {
  differentiate,
  evaluateExact,
  evaluateFloat,
  evaluationProblems,
  restrictions,
} from "./index.js";
import type { Scope } from "./scope.js";

const { sin, cos, tan, ln, log, arctan, arcsin, e, infinity } = constants;
const { sinh, cosh, tanh, sech, csch, coth } = constants;
const f = symbol("f");

/**
 * Throws unless `result` matches a central difference of `node` in x at
 * several points where both have values.
 */
function expectDerivativeOf(node: Node, result: Node, scope: Scope = {}) {
  const value = compileFloat(node, scope, "x");
  const slope = compileFloat(result, scope, "x");
  let checked = 0;
  for (const x of [-2.3, -1.7, -0.6, -0.3, 0.2, 0.45, 0.8, 1.3, 2.1, 2.9]) {
    const h = 1e-5;
    const estimate = (value(x + h) - value(x - h)) / (2 * h);
    const exact = slope(x);
    if (!Number.isFinite(estimate) || !Number.isFinite(exact)) continue;
    checked++;
    const scale = Math.max(1, Math.abs(exact));
    if (Math.abs(estimate - exact) > 1e-4 * scale) {
      throw new Error(
        `At x = ${x}, ${toDebugString(result)} is ${exact}, but the slope of ${toDebugString(node)} is about ${estimate}`,
      );
    }
  }
  if (checked < 3)
    throw new Error(`Too few points checked for ${toDebugString(node)}`);
}

/** The derivative in x, as text, after checking it numerically. */
function derived(node: Node, scope: Scope = {}): string {
  const result = differentiate(node, "x", { scope });
  expectDerivativeOf(node, result, scope);
  return toDebugString(result);
}

describe("differentiate", () => {
  test.each<[string, Node, string]>([
    ["a number", integer(5), "0"],
    ["the variable", symbol("x"), "1"],
    ["a multiple", multiply.implicit(3, "x"), "3"],
    ["a power", power("x", 2), "2x"],
    [
      "a polynomial",
      add(
        subtract(add(power("x", 3), multiply.implicit(2, power("x", 2))), "x"),
        7,
      ),
      "3x^2 + 4x - 1",
    ],
    ["a negative power", power("x", -1), "-x^(-2)"],
    ["a square root", sqrt("x"), "1 / (2root(x, 2))"],
    ["a power of a sum", power(add(power("x", 2), 1), 3), "6x(x^2 + 1)^2"],
    [
      "a product",
      multiply.implicit("x", call.bare(sin, "x")),
      "sin x + x · cos x",
    ],
    [
      "a quotient",
      divide(add(power("x", 2), 1), subtract("x", 1)),
      "(x^2 - 2x - 1) / (x - 1)^2",
    ],
    ["a chain", call(sin, power("x", 2)), "2x · cos(x^2)"],
    ["e to the x", power(e, "x"), "e^x"],
    ["a number to the x", power(2, "x"), "2^x · ln(2)"],
    ["x to the x", power("x", "x"), "x^x · (ln x + 1)"],
    ["ln", call.bare(ln, "x"), "1 / x"],
    ["ln of a sum", call(ln, add(power("x", 2), 1)), "2x / (x^2 + 1)"],
    ["log", call.bare(log, "x"), "1 / (x · ln(10))"],
    ["tan", call.bare(tan, "x"), "sec^2 x"],
    ["cos", call.bare(cos, "x"), "-sin x"],
    ["arctan", call.bare(arctan, "x"), "1 / (1 + x^2)"],
    ["arcsin", call.bare(arcsin, "x"), "1 / root(1 - x^2, 2)"],
    ["sinh", call.bare(sinh, "x"), "cosh x"],
    ["cosh", call.bare(cosh, "x"), "sinh x"],
    ["tanh", call.bare(tanh, "x"), "sech^2 x"],
    ["sech", call.bare(sech, "x"), "-(sech x · tanh x)"],
    ["csch", call.bare(csch, "x"), "-(csch x · coth x)"],
    ["coth", call.bare(coth, "x"), "-csch^2 x"],
    ["a chain through sinh", call(sinh, power("x", 2)), "2x · cosh(x^2)"],
    ["an absolute value", abs("x"), "x / abs(x)"],
    ["a sign", sign("x"), "0"],
    ["a negation", negate(power("x", 3)), "-3x^2"],
    [
      "numbers reduced in a quotient",
      sqrt(add(power("x", 2), 1)),
      "x / root(x^2 + 1, 2)",
    ],
    [
      "a sign on the numerator",
      call.bare(ln, call.bare(cos, "x")),
      "-sin x / cos x",
    ],
    [
      "a constant over a sum",
      divide(1, add(power("x", 2), 1)),
      "-2x / (x^2 + 1)^2",
    ],
    [
      "a fraction inside",
      call(arctan, divide("x", 2)),
      "1 / (2(1 + (x / 2)^2))",
    ],
    [
      "factors kept in place",
      multiply.implicit(call.bare(constants.exp, "x"), call.bare(cos, "x")),
      "exp x · cos x - exp x · sin x",
    ],
  ])("%s", (_, node, expected) => {
    expect(derived(node)).toBe(expected);
  });

  test("another symbol is a constant", () => {
    expect(toDebugString(differentiate(symbol("a"), "x"))).toBe("0");
  });

  test("a function from the scope, through its argument", () => {
    const scope = { f: lambda(["t"], power("t", 2)) };
    expect(derived(call(f, multiply.implicit(3, "x")), scope)).toBe("18x");
  });

  test("a function that isn't defined, with the chain rule", () => {
    expect(toDebugString(differentiate(call(f, power("x", 2)), "x"))).toBe(
      "2xf′(x^2)",
    );
  });

  test("a symbol that depends on the variable, implicitly", () => {
    const circle = eq(add(power("x", 2), power("y", 2)), 25);
    expect(
      toDebugString(differentiate(circle, "x", { dependent: ["y"] })),
    ).toBe("2x + 2y · dy/dx = 0");
  });

  test("an equation's other symbols depend on the variable, unless told", () => {
    const line = eq("y", add("x", 2));
    expect(toDebugString(differentiate(line, "x"))).toBe("dy/dx = 1");
    const scaled = eq("y", multiply.implicit("a", "x"));
    expect(toDebugString(differentiate(scaled, "x"))).toBe(
      "dy/dx = x · da/dx + a",
    );
    expect(
      toDebugString(differentiate(scaled, "x", { dependent: ["y"] })),
    ).toBe("dy/dx = a");
  });

  test("again, a symbol that depends on the variable", () => {
    const first = differentiate(symbol("y"), "x", { dependent: ["y"] });
    expect(toDebugString(first)).toBe("dy/dx");
    expect(toDebugString(differentiate(first, "x", { dependent: ["y"] }))).toBe(
      "d^2y/dx^2",
    );
  });
});

describe("carrying out derivatives", () => {
  test.each<[string, Node, string]>([
    ["one", derivative(power("x", 3), "x"), "3x^2"],
    ["a second derivative", derivative(power("x", 3), "x", "x"), "6x"],
    ["inside an expression", add(1, derivative(power("x", 2), "x")), "1 + 2x"],
    [
      "a known function's derivative",
      call(functionDerivative(sin), "x"),
      "cos(x)",
    ],
    [
      "a defined function's derivative",
      call(functionDerivative(f, 2), "x"),
      "6x",
    ],
  ])("%s", (_, node, expected) => {
    const scope = { f: lambda(["t"], power("t", 3)) };
    expect(toDebugString(differentiate(node, { scope }))).toBe(expected);
  });

  test("leaves the derivative of a lone symbol, which names a quantity", () => {
    const dydx = derivative("y", "x");
    expect(differentiate(dydx)).toBe(dydx);
  });

  test("gives back the same node with no derivatives in it", () => {
    const node = add(power("x", 2), 1);
    expect(differentiate(node)).toBe(node);
  });
});

describe("what can't be differentiated", () => {
  test("something over 0 is left as it is, not an error", () => {
    const input = add(divide("x", 0), power("x", 2));
    expect(() => differentiate(input, "x")).not.toThrow();
  });

  test.each<[string, Node]>([
    ["a factorial", factorial("x")],
    ["a limit", limit(divide(1, "t"), "t", "x")],
    ["a sum with the variable in a bound", summation("n", "n", 1, "x")],
    ["a sum whose index is the variable", summation("y", "x", 1, "k")],
    ["a product over an index", product(add("x", "n"), "n", 1, "k")],
  ])("throws for %s", (_, node) => {
    expect(() => differentiate(node, "x", { dependent: ["y"] })).toThrow(
      TypeError,
    );
  });

  test.each<[string, Node, Node]>([
    [
      "a series, without the constant term",
      summation(divide(power("x", "n"), factorial("n")), "n", 0, infinity),
      summation(
        divide(multiply("n", power("x", subtract("n", 1))), factorial("n")),
        "n",
        1,
        infinity,
      ),
    ],
    [
      "a first term that isn't constant, kept",
      summation(power("x", "n"), "n", 1, "k"),
      summation(multiply("n", power("x", subtract("n", 1))), "n", 1, "k"),
    ],
    [
      "a bound that isn't a number",
      summation(multiply("n", power("x", 2)), "n", "a", "b"),
      summation(multiply(2, "n", "x"), "n", "a", "b"),
    ],
    ["no x in it", summation("n", "n", 1, "k"), integer(0)],
    [
      "with x around it",
      multiply("x", summation(multiply("a", "n"), "n", 1, "k")),
      summation(multiply("a", "n"), "n", 1, "k"),
    ],
    [
      "few enough terms to write out",
      summation(power("x", "n"), "n", 0, 2),
      add(1, multiply(2, "x")),
    ],
  ])("a sum over an index: %s", (_, node, expected) => {
    expect(toDebugString(differentiate(node, "x"))).toBe(
      toDebugString(expected),
    );
  });

  test("a sum's derivative is right at 0, where 0 · x⁻¹ isn't", () => {
    const sum = summation(power("x", "n"), "n", 0, "k");
    const slope = compileFloat(differentiate(sum, "x"), { k: 3 });
    expect([0, 2].map(slope)).toEqual([1, 17]);
  });
});

describe("evaluating derivatives", () => {
  const t = symbol("t");
  const cube = { f: lambda([t], power(t, 3)) };

  test.each<[string, Node, Scope, number]>([
    ["at a point from the scope", derivative(power("x", 2), "x"), { x: 3 }, 6],
    [
      "in a definition",
      call(f, 2),
      { f: lambda([t], derivative(power(t, 3), t)) },
      12,
    ],
    ["of a defined function", call(functionDerivative(f), 2), cube, 12],
    [
      "of a function given an expression",
      call(functionDerivative(f), multiply.implicit(2, "a")),
      { ...cube, a: 1 },
      12,
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(evaluateFloat(node, scope)).toBeCloseTo(expected, 12);
  });

  test("compiled, at many points", () => {
    const slope = compileFloat(derivative(power("x", 3), "x"), {}, "x");
    expect([1, 2, 3].map(slope)).toEqual([3, 12, 27]);
  });

  test("exactly", () => {
    const node = derivative(power("x", 2), "x");
    expect(toDebugString(evaluateExact(node, { x: 0.25 })!)).toBe("1/2");
  });

  test("a lone symbol's derivative has no value", () => {
    expect(evaluationProblems(derivative("y", "x"))).toEqual([
      { kind: "notANumber", node: derivative("y", "x") },
    ]);
  });

  test("a symbol a derivative needs is missing from the scope", () => {
    const node = derivative(multiply.implicit("a", power("x", 2)), "x");
    expect(evaluationProblems(node, {}, { variables: ["x"] })).toEqual([
      { kind: "unknown", symbol: symbol("a") },
    ]);
  });

  test("restrictions cover the derivative as well as what's differentiated", () => {
    const node = derivative(call.bare(ln, "x"), "x");
    expect(restrictions(node, {}, "x").map((r) => toDebugString(r))).toEqual([
      "x > 0",
      "x ≠ 0",
    ]);
  });
});
