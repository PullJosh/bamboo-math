import {
  add,
  call,
  constants,
  divide,
  eq,
  fraction,
  ge,
  integer,
  lambda,
  limit,
  multiply,
  piecewise,
  power,
  product,
  sqrt,
  subtract,
  summation,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { compileCurve } from "./curve.js";
import { domain } from "./domain.js";
import { evaluateExact } from "./exact.js";
import { compileFloat, evaluateFloat } from "./float.js";
import { compileHolds, holds } from "./holds.js";
import { compileKeyPoints } from "./keyPoints.js";
import { findLimit } from "./limit.js";
import { compileRange } from "./range.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";
import { simplifyArithmetic } from "./arithmetic.js";

// A negative number to a power is real when the power's exact value is a
// fraction with an odd denominator, however it's written, and everything in
// compute agrees about it.

const x = symbol("x");
const n = symbol("n");
const a = symbol("a");
const f = symbol("f");
const third = divide(1, 3);

/** Expects a number, but for rounding, or NaN. */
const expectClose = (value: number, expected: number) =>
  Number.isNaN(expected)
    ? expect(value).toBeNaN()
    : expect(value).toBeCloseTo(expected, 12);

/** An exponent, the scope it's in, and −8 to it: NaN for no real value. */
type Case = [string, Node, Scope, number];

const cases: Case[] = [
  ["⅓", fraction(1, 3), {}, -2],
  ["1 ÷ 3", third, {}, -2],
  ["−1 ÷ 3", divide(-1, 3), {}, -0.5],
  ["2 ÷ 3", divide(2, 3), {}, 4],
  ["2 ÷ 6", divide(2, 6), {}, -2],
  ["3 ÷ 3", divide(3, 3), {}, -8],
  ["⅓ + 0", add(fraction(1, 3), 0), {}, -2],
  ["1 ÷ 3 · 3, whole but for rounding", multiply(third, 3), {}, -8],
  ["1/n", divide(1, n), { n: 3 }, -2],
  ["1/n, n even", divide(1, n), { n: 2 }, NaN],
  ["a, given as ⅓", a, { a: fraction(1, 3) }, -2],
  ["a, given as 1 ÷ 3", a, { a: third }, -2],
  ["a, given as a float that isn't ⅓", a, { a: 1 / 3 }, NaN],
  ["a, defined by another", a, { a: divide(1, n), n: 3 }, -2],
  ["1 ÷ 2", divide(1, 2), {}, NaN],
  ["√2", sqrt(2), {}, NaN],
  ["π", constants.pi, {}, NaN],
];

describe.each(cases)("a power of %s", (_, exponent, scope, expected) => {
  const node = power(-8, exponent);
  const ofX = power(x, exponent);
  const isReal = !Number.isNaN(expected);

  test("evaluates to the same exactly and in floating point", () => {
    expectClose(evaluateFloat(node, scope), expected);
    expectClose(compileFloat(ofX, scope)(-8), expected);
    const exact = evaluateExact(node, scope);
    expectClose(exact ? evaluateFloat(exact) : NaN, expected);
    expectClose(evaluateFloat(simplifyArithmetic(node), scope), expected);
  });

  test("holds where its value does", () => {
    const value = isReal ? fraction(expected * 2, 2) : integer(1);
    const relation = eq(ofX, value);
    const holding = isReal ? true : undefined;
    expect(holds(relation, { ...scope, x: -8 })).toBe(holding);
    expect(compileHolds(relation, scope, ["x"])(-8)).toBe(holding);
  });

  test("has a domain, a limit and bounds that reach −8 if it's real", () => {
    const restricted = restrictions(ofX, scope).map((r) =>
      compileHolds(r, scope, ["x"])(-8),
    );
    expect(restricted.every((r) => r === true)).toBe(isReal);
    const { set } = domain(ofX, scope);
    expect(set?.kind === "interval").toBe(!isReal);
    const found = findLimit(ofX, x, -8, { scope });
    expectClose(
      found.value ? evaluateFloat(found.value, scope) : NaN,
      expected,
    );
    const { low, high } = compileRange(ofX, scope, "x")!(-8, -8);
    expect(low <= high).toBe(isReal);
  });
});

test("a graph has its left half", () => {
  const { pieces } = compileCurve(
    power(x, third),
    {},
    "x",
  )({ x: [-8, 8] }, 0.1);
  expect(pieces.flat()[0]).toMatchObject({ t: -8 });
  expect(pieces.flat()[0]!.v).toBeCloseTo(-2, 12);
  const points = compileKeyPoints(
    add(power(x, third), 2),
    {},
    "x",
  )({ x: [-10, 10] }, 0.1);
  expect(points.filter(({ kinds }) => kinds.includes("zero"))).toMatchObject([
    { t: -8 },
  ]);
});

describe("exponents with names bound around them", () => {
  test.each<[string, Node, Scope, number]>([
    [
      "a function's argument",
      call(f, third),
      { f: lambda(["t"], power(-8, "t")) },
      -2,
    ],
    [
      "an argument passed on",
      call(f, 3),
      {
        f: lambda(["t"], call("g", divide(1, "t"))),
        g: lambda(["t"], power(-8, "t")),
      },
      -2,
    ],
    [
      "one function called with different arguments",
      subtract(call(f, 3), call(f, 1)),
      { f: lambda(["t"], power(-8, divide(1, "t"))) },
      6,
    ],
    [
      "an argument that hides a value in the scope",
      call(f, 2),
      { f: lambda(["t"], power(-8, divide(1, "t"))), t: 3 },
      NaN,
    ],
    ["a sum's index", summation(power(-8, divide(1, n)), n, 3, 3), {}, -2],
    [
      "a sum's index, with a value in the scope",
      summation(power(-8, divide(1, n)), n, 2, 2),
      { n: 3 },
      NaN,
    ],
    [
      "a product's index",
      product(power(-1, divide(1, add(multiply(2, n), 1))), n, 1, 3),
      {},
      -1,
    ],
  ])("%s", (_, node, scope, expected) => {
    expectClose(evaluateFloat(node, scope), expected);
    const exact = evaluateExact(node, scope);
    expectClose(exact ? evaluateFloat(exact) : NaN, expected);
  });

  test("an index matches the restrictions of the sum written out", () => {
    const sum = summation(
      power(x, divide(1, subtract(multiply(2, n), 1))),
      n,
      1,
      2,
    );
    expect(restrictions(sum)).toEqual([]);
    expect(compileFloat(sum)(-8)).toBeCloseTo(-10, 12);
  });
});

describe("an exponent with a compiled variable in it", () => {
  test.each<[string, Node, Scope]>([
    ["x", power(-8, divide(1, x)), {}],
    ["x, with a value in the scope", power(-8, divide(1, x)), { x: 3 }],
    ["a name defined by x", power(-8, a), { a: divide(1, x) }],
    [
      "a name defined by x, with a value in the scope",
      power(-8, a),
      { a: divide(1, x), x: 3 },
    ],
    [
      "x, as a function's argument",
      call(f, x),
      { f: lambda(["t"], power(-8, divide(1, "t"))) },
    ],
  ])("has a value only where it's whole: %s", (_, node, scope) => {
    const at = compileFloat(node, scope);
    expect(at(3)).toBeNaN();
    expect(at(1)).toBe(-8);
  });
});

test("cases and limits in an exponent are worked out too", () => {
  const cased = piecewise([[third, ge(a, 0)]], fraction(1, 2));
  expect(evaluateFloat(power(-8, cased), { a: 1 })).toBeCloseTo(-2, 12);
  expect(evaluateFloat(power(-8, cased), { a: -1 })).toBeNaN();
  const limited = limit(divide("t", 3), "t", 1);
  expect(evaluateFloat(power(-8, limited))).toBeCloseTo(-2, 12);
});

test("a definition that refers to itself still has no value", () => {
  expect(evaluateFloat(a, { a: power(-8, a) })).toBeNaN();
});
