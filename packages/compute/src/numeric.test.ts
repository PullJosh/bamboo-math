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
  sqrt,
  subtract,
  symbol,
  tuple,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  evaluate,
  evaluationProblems,
  type EvaluationProblem,
  type Scope,
} from "./numeric.js";

const x = symbol("x");
const f = symbol("f");
const a = symbol("a");
const b = symbol("b");

describe("evaluate", () => {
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
    expect(evaluate(node, scope)).toBeCloseTo(expected, 12);
  });

  test.each<[string, Node, Scope]>([
    ["a symbol the scope doesn't give", x, {}],
    ["a square root of a negative", sqrt(-1), {}],
    ["an even root of a negative", power(-8, fraction(1, 2)), {}],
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
    expect(evaluate(node, scope)).toBeNaN();
  });
});

describe("evaluationProblems", () => {
  test.each<[string, Node, Scope, EvaluationProblem[]]>([
    ["every symbol given", add(x, 1), { x: 1 }, []],
    ["a parameter is bound", call(f, 1), { f: lambda([x], x) }, []],
    [
      "an unknown symbol, once",
      multiply(a, a, x),
      { x: 1 },
      [{ kind: "unknown", symbol: a }],
    ],
    [
      "an unknown symbol inside a definition",
      a,
      { a: add(b, 1) },
      [{ kind: "unknown", symbol: b }],
    ],
    ["an unknown function", call(f, 1), {}, [{ kind: "unknown", symbol: f }]],
    [
      "a circular definition",
      a,
      { a: add(b, 1), b: a },
      [{ kind: "circular", symbol: a }],
    ],
    [
      "a function called with the wrong arity",
      call(f, 1, 2),
      { f: lambda([x], x) },
      [{ kind: "arity", symbol: f, expected: 1, given: 2 }],
    ],
    ["i", constants.i, {}, [{ kind: "notANumber", node: constants.i }]],
    [
      "an equation",
      eq(x, 1),
      { x: 1 },
      [{ kind: "notANumber", node: eq(x, 1) }],
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(evaluationProblems(node, scope)).toEqual(expected);
  });
});
