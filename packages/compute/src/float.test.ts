import {
  abs,
  add,
  approximate,
  call,
  constants,
  decimal,
  divide,
  eq,
  factorial,
  fraction,
  lambda,
  multiply,
  negate,
  plusMinus,
  power,
  root,
  sign,
  sqrt,
  subtract,
  symbol,
  tuple,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { compileFloat, evaluateFloat } from "./float.js";
import type { Scope } from "./scope.js";

const x = symbol("x");
const f = symbol("f");
const a = symbol("a");
const b = symbol("b");

/** The value of `node` with nothing for a variable, so `x` comes from the scope. */
const float = (node: Node, scope: Scope) => compileFloat(node, scope, "t")(0);

describe("compileFloat", () => {
  test.each<[string, Node, Scope, number]>([
    ["a rational", fraction(3, 4), {}, 0.75],
    ["a decimal", decimal("-2.5"), {}, -2.5],
    ["an approximate number", approximate("3.14", 3), {}, 3.14],
    ["π", constants.pi, {}, Math.PI],
    ["e", constants.e, {}, Math.E],
    ["infinity", constants.infinity, {}, Infinity],
    ["a symbol from the scope", x, { x: 3 }, 3],
    ["a subscripted symbol", symbol("x", 1), { x_1: 5 }, 5],
    ["a sum", add(x, 1, 2), { x: 3 }, 6],
    ["a difference", subtract(x, 1), { x: 3 }, 2],
    ["a product", multiply(2, x, x), { x: 3 }, 18],
    ["a quotient", divide(x, 4), { x: 3 }, 0.75],
    ["a negation", negate(x), { x: 3 }, -3],
    ["a power", power(x, 3), { x: 2 }, 8],
    ["a square root", sqrt(x), { x: 9 }, 3],
    ["an odd root of a negative", root(-8, 3), {}, -2],
    [
      "an odd-denominator power of a negative",
      power(-8, fraction(1, 3)),
      {},
      -2,
    ],
    ["an even-numerator power of a negative", power(-8, fraction(2, 3)), {}, 4],
    ["an absolute value", abs(x), { x: -3 }, 3],
    ["a sign", sign(x), { x: -3 }, -1],
    ["the sign of 0", sign(x), { x: 0 }, 0],
    ["a factorial", factorial(5), {}, 120],
    ["sin", call(constants.sin, divide(constants.pi, 2)), {}, 1],
    ["ln", call(constants.ln, constants.e), {}, 1],
    ["log is base 10", call(constants.log, 1000), {}, 3],
    ["log with a base", call(constants.log, 8, 2), {}, 3],
    [
      "a symbol defined by an expression",
      multiply(2, a),
      { a: add(b, 1), b: 2 },
      6,
    ],
    [
      "a function defined by a lambda",
      call(f, 3),
      { f: lambda([x], power(x, 2)) },
      9,
    ],
    [
      "a function's parameter shadows the scope",
      call(f, 3),
      { f: lambda([x], add(x, 1)), x: 100 },
      4,
    ],
    [
      "a function using a definition",
      call(f, 2),
      { f: lambda([x], multiply(a, x)), a: 5 },
      10,
    ],
    [
      "a function of a function",
      call(f, call(f, 2)),
      { f: lambda([x], power(x, 2)) },
      16,
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(float(node, scope)).toBeCloseTo(expected, 12);
  });

  // ⁿ√a and a^(1/n) share their real domain: a root's odd index, like a
  // power's exponent written as a rational with an odd denominator, is real
  // for a negative base.
  test.each([2, 3, -2, -3, 4, 5])(
    "the %ith root agrees with the power of its reciprocal",
    (n) => {
      for (const at of [-8, -0.5, 0, 0.5, 8]) {
        const rooted = float(root(x, n), { x: at });
        const powered = float(power(x, fraction(1, n)), { x: at });
        expect(Object.is(rooted, powered) || rooted === powered).toBe(true);
      }
    },
  );

  test.each<[string, Node, Scope]>([
    ["a symbol the scope doesn't give", x, {}],
    ["a square root of a negative", sqrt(-1), {}],
    ["an even root of a negative", power(-8, fraction(1, 2)), {}],
    ["a zeroth root of 0", root(0, 0), {}],
    ["a zeroth root of 2", root(2, 0), {}],
    ["the xth root of x at 0", root(x, x), { x: 0 }],
    ["the xth root of x just left of 0", root(x, x), { x: -1e-4 }],
    ["a logarithm of a negative", call(constants.ln, -1), {}],
    ["i", constants.i, {}],
    ["±", plusMinus(1, 2), {}],
    ["an equation", eq(x, 1), { x: 1 }],
    ["a tuple", tuple(1, 2), {}],
    ["a definition that refers to itself", a, { a: add(a, 1) }],
    [
      "a function called with too many arguments",
      call(f, 1, 2),
      { f: lambda([x], x) },
    ],
    ["a symbol called as a function", call(a, 1), { a: 2 }],
    ["a factorial of a fraction", factorial(fraction(1, 2)), {}],
    [
      "a definition can't see a function's parameter",
      call(f, 2),
      { f: lambda([x], a), a: x },
    ],
  ])("%s is NaN", (_, node, scope) => {
    expect(float(node, scope)).toBeNaN();
  });

  test("the variable takes each value given", () => {
    const fn = compileFloat(divide(1, x));
    expect([-2, -1, 0, 1, 2].map(fn)).toEqual([-0.5, -1, Infinity, 1, 0.5]);
  });

  test("the variable hides the scope's value for it", () => {
    expect(compileFloat(x, { x: 100 })(3)).toBe(3);
  });

  test("definitions see the variable", () => {
    expect(compileFloat(add(a, 1), { a: multiply(2, x) })(3)).toBe(7);
  });

  test("a function's parameter hides the variable", () => {
    const scope = { f: lambda([x], power(x, 2)) };
    expect(compileFloat(call(f, 3), scope)(100)).toBe(9);
  });

  describe("several variables", () => {
    const y = symbol("y");

    test("takes their values in order", () => {
      const fn = compileFloat(subtract(x, y), {}, ["x", "y"]);
      expect([fn(5, 2), fn(2, 5)]).toEqual([3, -3]);
    });

    test("definitions and functions see every variable", () => {
      const scope = { a: multiply(x, y), f: lambda([x], add(x, y)) };
      const fn = compileFloat(add(a, call(f, 1)), scope, ["x", "y"]);
      expect(fn(2, 3)).toBe(10);
    });

    test("the variables hide the scope's values for them", () => {
      const fn = compileFloat(add(x, y), { x: 100, y: 100 }, ["x", "y"]);
      expect(fn(1, 2)).toBe(3);
    });
  });
});

describe("evaluateFloat", () => {
  test.each<[string, Node, Scope, number]>([
    ["a rational", fraction(3, 4), {}, 0.75],
    ["a symbol from the scope", multiply(2, x), { x: 1.5 }, 3],
    ["a definition", add(a, 1), { a: multiply(2, b), b: 3 }, 7],
    ["infinity", divide(1, 0), {}, Infinity],
    ["negative infinity", divide(-1, 0), {}, -Infinity],
    ["no real value", sqrt(-1), {}, NaN],
    ["a symbol the scope doesn't give", x, {}, NaN],
  ])("%s", (_, node, scope, expected) => {
    expect(evaluateFloat(node, scope)).toBe(expected);
  });
});
