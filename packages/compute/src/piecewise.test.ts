import {
  abs,
  add,
  approximate,
  call,
  chain,
  constants,
  derivative,
  divide,
  eq,
  factorial,
  fraction,
  ge,
  gt,
  integer,
  integral,
  lambda,
  limit,
  lt,
  multiply,
  ne,
  negate,
  not,
  or,
  piecewise,
  power,
  product,
  sqrt,
  subtract,
  summation,
  symbol,
  system,
  toDebugString,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { compileCurve } from "./curve.js";
import { differentiate } from "./differentiate.js";
import { domain } from "./domain.js";
import { evaluateExact } from "./exact.js";
import { compileFloat, evaluateFloat } from "./float.js";
import { integrate } from "./integrate/index.js";
import { compileKeyPoints } from "./keyPoints.js";
import { findLimit } from "./limit.js";
import { evaluationProblems, type EvaluationProblem } from "./problems.js";
import type { Scope } from "./scope.js";

const a = symbol("a");
const f = symbol("f");
const n = symbol("n");
const x = symbol("x");
const { infinity } = constants;

const absolute = piecewise([
  [x, ge(x, 0)],
  [negate(x), lt(x, 0)],
]);
const step = piecewise([[1, gt(x, 0)]], 0);

describe("evaluating piecewise functions", () => {
  test.each<[string, Node, Scope, Node | undefined]>([
    ["the first case", absolute, { x: 3 }, integer(3)],
    ["a later case", absolute, { x: -3 }, integer(3)],
    ["at the edge of a case", absolute, { x: 0 }, integer(0)],
    ["otherwise", step, { x: 0 }, integer(0)],
    [
      "no case and no otherwise",
      piecewise([[1, gt(x, 0)]]),
      { x: 0 },
      undefined,
    ],
    [
      "the first of two cases that hold",
      piecewise([
        [1, gt(x, 0)],
        [2, gt(x, 1)],
      ]),
      { x: 5 },
      integer(1),
    ],
    [
      "a case that has no value where it doesn't hold",
      piecewise([[divide(1, x), ne(x, 0)]], 7),
      { x: 0 },
      integer(7),
    ],
    [
      "a case that has no value where it holds",
      piecewise([[sqrt(x), lt(x, 0)]], 7),
      { x: -1 },
      undefined,
    ],
    [
      "an undefined condition, before one that holds",
      piecewise([
        [1, gt(divide(1, x), 0)],
        [2, eq(x, 0)],
      ]),
      { x: 0 },
      integer(2),
    ],
    [
      "an undefined condition, then otherwise",
      piecewise([[1, gt(sqrt(x), 1)]], 0),
      { x: -1 },
      integer(0),
    ],
    [
      "an undefined condition alone",
      piecewise([[1, gt(sqrt(x), 1)]]),
      { x: -1 },
      undefined,
    ],
    [
      "not of an undefined condition, which doesn't hold either",
      piecewise([[1, not(gt(divide(1, x), 0))]], 0),
      { x: 0 },
      integer(0),
    ],
    [
      "an undefined condition with an inexact part first",
      piecewise([[1, gt(add(constants.e, divide(1, x)), 0)]], 0),
      { x: 0 },
      integer(0),
    ],
    [
      "an undefined condition in a function",
      call(f, 0),
      { f: lambda([x], piecewise([[1, gt(divide(1, x), 0)]], 3)), x: 1 },
      integer(3),
    ],
    [
      "an undefined condition through a definition",
      piecewise([[1, gt(a, 0)]], 3),
      { a: divide(1, x), x: 0 },
      integer(3),
    ],
    [
      "a factorial with no value in a condition",
      piecewise([[1, gt(factorial(x), 0)]], 3),
      { x: -1 },
      integer(3),
    ],
    [
      "one with no value inside a condition",
      piecewise([[1, gt(piecewise([[5, gt(x, 0)]]), 0)]], 3),
      { x: -1 },
      integer(3),
    ],
    [
      "a symbol with no value in a condition",
      piecewise([[1, gt(a, 0)]], 3),
      {},
      undefined,
    ],
    [
      "a symbol with no value beside an undefined side",
      piecewise([[1, gt(divide(a, x), 0)]], 3),
      { x: 0 },
      undefined,
    ],
    [
      "a definition that needs a symbol only a function has",
      call(f, 1),
      { f: lambda([x], piecewise([[1, gt(a, 0)]], 3)), a: add(x, 1) },
      undefined,
    ],
    [
      "a definition that refers to itself",
      a,
      { a: piecewise([[1, gt(a, 0)]], 3) },
      undefined,
    ],
    [
      "a limit that isn't worked out in a condition",
      piecewise([[1, gt(limit(step, x, 0), 0)]], 3),
      {},
      undefined,
    ],
    [
      "a chain up to ∞",
      piecewise([[1, chain(0, "le", x, "lt", infinity)]], 0),
      { x: 2 },
      integer(1),
    ],
    [
      "a system",
      piecewise([[1, system(gt(x, 0), lt(x, 5))]], 0),
      { x: 5 },
      integer(0),
    ],
    ["or", piecewise([[1, or(lt(x, 0), gt(x, 5))]], 0), { x: 6 }, integer(1)],
    ["not", piecewise([[1, not(lt(x, 0))]], 0), { x: 6 }, integer(1)],
    [
      "a definition in a condition",
      piecewise([[1, gt(x, a)]], 0),
      { x: 6, a: add(x, 1) },
      integer(0),
    ],
    [
      "in a function",
      call(f, -4),
      { f: lambda([x], absolute), x: 100 },
      integer(4),
    ],
    [
      "in a sum",
      summation(piecewise([[n, gt(n, 2)]], 0), n, 1, 4),
      { n: 1 },
      integer(7),
    ],
    [
      "a sum's index inside a function's parameter of the same name",
      call(
        lambda([n], add(n, summation(piecewise([[n, gt(n, 2)]], 0), n, 1, 4))),
        10,
      ),
      {},
      integer(17),
    ],
    [
      "in a product",
      product(piecewise([[2, gt(n, 2)]], 1), n, 1, 4),
      {},
      integer(4),
    ],
    [
      "one inside another",
      piecewise([[step, lt(x, 5)]], 9),
      { x: 3 },
      integer(1),
    ],
    [
      "one inside a condition",
      piecewise([[3, eq(step, 1)]], 9),
      { x: 3 },
      integer(3),
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(evaluateExact(node, scope)).toEqual(expected);
    const float = evaluateFloat(node, scope);
    expect(float).toBe(expected ? evaluateFloat(expected) : NaN);
  });

  test("an inexact side is compared in floating point", () => {
    const node = call(lambda([n], piecewise([[1, gt(constants.e, n)]], 0)), 2);
    expect(evaluateExact(node)).toEqual(integer(1));
  });

  test("an approximate value stays approximate", () => {
    expect(
      evaluateExact(piecewise([[approximate("0.5"), gt(x, 0)]]), { x: 1 }),
    ).toMatchObject({ kind: "approximate" });
  });

  test("a compiled one at many points", () => {
    const g = compileFloat(absolute);
    expect([-2, 0, 3].map(g)).toEqual([2, 0, 3]);
  });

  test("a side too large for a float compares, even in a function", () => {
    const large = power(abs(n), divide(1, n));
    const node = call(lambda([n], piecewise([[1, gt(large, 5)]], 0)), x);
    expect(compileFloat(node)(-0.001)).toBe(1);
    const pole = call(lambda([n], piecewise([[1, gt(divide(1, n), 5)]], 0)), x);
    expect(compileFloat(pole)(0)).toBe(0);
  });

  test("a side too large for a float along the way isn't undefined", () => {
    const square = power(x, 2);
    const node = piecewise([[1, ge(subtract(square, square), 0)]], 0);
    expect(compileFloat(node)(1e200)).toBe(NaN);
    expect(compileFloat(node)(2)).toBe(1);
  });

  test("a compiled one where its condition is undefined", () => {
    const g = compileFloat(piecewise([[1, gt(sqrt(x), 1)]], 0));
    expect([-1, 0, 4].map(g)).toEqual([0, 0, 1]);
  });
});

describe("problems of a piecewise function", () => {
  const notANumber = (node: Node): EvaluationProblem => ({
    kind: "notANumber",
    node,
  });
  test.each<[string, Node, Scope, EvaluationProblem[]]>([
    ["none", absolute, { x: 1 }, []],
    [
      "none, with logic and a system",
      piecewise([
        [1, or(not(gt(x, 0)), lt(x, 0))],
        [2, system(gt(x, 0), lt(x, 9))],
      ]),
      { x: 1 },
      [],
    ],
    [
      "symbols in a value, a condition and otherwise",
      piecewise([[a, gt(x, 0)]], n),
      {},
      [a, x, n].map((s) => ({ kind: "unknown", symbol: s })),
    ],
    [
      "a side that isn't a number",
      piecewise([[1, gt(constants.i, 0)]]),
      {},
      [notANumber(constants.i)],
    ],
    ["none, for a derivative", derivative(absolute, x), { x: 1 }, []],
  ])("%s", (_, node, scope, expected) => {
    expect(evaluationProblems(node, scope)).toEqual(expected);
  });

  test("no exact value where no case holds", () => {
    const node = piecewise([[1, gt(x, 0)]]);
    expect(evaluationProblems(node, { x: 0 }, { exact: true })).toEqual([
      { kind: "noValue", node },
    ]);
  });
});

const sine = call(constants.sin, x);
const minusInfinity = negate(infinity);
/** `1` on the right of 0, and no value elsewhere. */
const half = piecewise([[1, gt(x, 0)]]);
/** `x²` with the point at 1 moved to 3. */
const moved = piecewise([[power(x, 2), ne(x, 1)]], 3);
const reciprocal = piecewise([[divide(1, x), gt(x, 0)]], 1);
/** A case so narrow that sampling steps over it. */
const narrow = piecewise(
  [[1000, chain(fraction(1, 3), "lt", x, "lt", fraction(1001, 3000))]],
  0,
);
/** Breaks where `√x = 1`, which isn't solved. */
const unsolved = piecewise([[1, gt(sqrt(x), 1)]], 0);
/** Breaks at every multiple of π. */
const endless = piecewise([[1, gt(sine, 0)]], 0);

describe("derivatives of piecewise functions", () => {
  test.each<[string, Node, string]>([
    ["a corner has none", absolute, "{ 1 if x > 0; -1 if x < 0 }"],
    ["a jump has none", step, "{ 0 if x > 0; 0 if x ≠ 0 }"],
    ["a moved point has none", moved, "{ 2x if x ≠ 1 }"],
    [
      "a smooth join has one",
      piecewise([[power(x, 2), lt(x, 1)]], subtract(multiply(2, x), 1)),
      "{ 2x if x < 1; 2 otherwise }",
    ],
    [
      "an edge that can't be solved for is left out",
      piecewise([[x, gt(sine, 0)]], 0),
      "{ 1 if sin(x) > 0; 0 if sin(x) ≠ 0 }",
    ],
    [
      "an edge at a symbol is left out",
      piecewise([[x, lt(x, a)]], 0),
      "{ 1 if x < a; 0 if x ≠ a }",
    ],
  ])("%s", (_, node, expected) => {
    expect(toDebugString(differentiate(node, "x"))).toBe(expected);
  });

  test("evaluated", () => {
    const slope = compileFloat(derivative(absolute, x));
    expect([-2, 0, 3].map(slope)).toEqual([-1, NaN, 1]);
  });
});

/** A result as text, or its problem's kind. */
const text = (found: { value?: Node; set?: Node; problem?: unknown }) => {
  const result = found.value ?? found.set;
  return result
    ? toDebugString(result)
    : `(${(found.problem as { kind: string }).kind})`;
};

describe("limits of piecewise functions", () => {
  test.each<[string, Node, Node | number, string, string, string]>([
    // Each is what it is from the left, from the right and from both.
    ["a jump", step, 0, "0", "1", "(sidesDiffer)"],
    ["a corner", absolute, 0, "0", "0", "0"],
    ["a moved point", moved, 1, "1", "1", "1"],
    ["a pole on one side", reciprocal, 0, "1", "∞", "(sidesDiffer)"],
    ["no case on one side", half, 0, "(noValue)", "1", "(noValue)"],
    ["away from its breaks", step, 5, "1", "1", "1"],
    [
      "breaks that can't be listed",
      unsolved,
      1,
      "(unknown)",
      "(unknown)",
      "(unknown)",
    ],
  ])("%s", (_, node, point, left, right, both) => {
    expect(text(findLimit(node, "x", point, { side: "left" }))).toBe(left);
    expect(text(findLimit(node, "x", point, { side: "right" }))).toBe(right);
    expect(text(findLimit(node, "x", point))).toBe(both);
  });

  test("at infinity", () => {
    expect(text(findLimit(absolute, "x", minusInfinity))).toBe("∞");
    expect(text(findLimit(step, "x", minusInfinity))).toBe("0");
    expect(text(findLimit(endless, "x", infinity))).toBe("(unknown)");
  });

  test("where a definition says it breaks", () => {
    const node = piecewise([[1, gt(x, a)]], 0);
    const scope = { a: 2 };
    expect(text(findLimit(node, "x", 2, { side: "right", scope }))).toBe("1");
  });
});

describe("integrals of piecewise functions", () => {
  test.each<[string, Node, number, number, string]>([
    ["a corner", absolute, -1, 2, "5/2"],
    ["a jump", step, -1, 1, "1"],
    ["backwards", step, 1, -1, "-1"],
    ["a narrow case", narrow, 0, 3, "1/3"],
    ["a moved point adds nothing", moved, 0, 2, "8/3"],
    ["a pole at a break", reciprocal, -1, 1, "(diverges)"],
    ["no case for part of it", half, -1, 1, "(noValue)"],
    ["breaks that can't be listed", unsolved, 0, 4, "(unknown)"],
  ])("%s", (_, node, from, to, expected) => {
    expect(text(integrate(node, "x", { from, to }))).toBe(expected);
    const float = evaluateFloat(integral(node, x, from, to));
    const isValue = !expected.startsWith("(");
    expect(Number.isNaN(float)).toBe(!isValue);
  });

  test("a narrow case in floating point", () => {
    expect(evaluateFloat(integral(narrow, x, 0, 3))).toBeCloseTo(1 / 3, 12);
  });

  test("a tail to infinity", () => {
    const tail = piecewise([[divide(1, power(x, 2)), gt(x, 1)]], 0);
    const found = integrate(tail, "x", { from: 0, to: infinity });
    expect(text(found)).toBe("1");
  });

  test("no antiderivative is given", () => {
    expect(text(integrate(absolute, "x"))).toBe("(noAntiderivative)");
  });
});

describe("domains of piecewise functions", () => {
  test.each<[string, Node, string]>([
    ["every case", absolute, "ℝ"],
    ["no value where no case holds", half, "(0, ∞)"],
    ["a case's own domain, only where it holds", reciprocal, "ℝ"],
    [
      "both kinds of gap",
      piecewise([[sqrt(x), lt(x, 4)]], divide(1, subtract(x, 5))),
      "[0, 5) ∪ (5, ∞)",
    ],
    ["in a function", subtract(sqrt(x), call(f, x)), "[0, ∞)"],
    ["endless pieces", piecewise([[1, gt(sine, 0)]]), "(endless)"],
  ])("%s", (_, node, expected) => {
    expect(text(domain(node, { f: lambda([x], step) }))).toBe(expected);
  });
});

test("one without the variable is a constant", () => {
  const constant = piecewise([[2, gt(a, 0)]], 0);
  const scope = { a: 1 };
  const area = integral(multiply(constant, x), x, 0, 3);
  expect(evaluateExact(area, scope)).toEqual(integer(9));
  expect(evaluateExact(limit(constant, x, 0), scope)).toEqual(integer(2));
  expect(domain(constant, scope).set).toEqual(constants.reals);
});

describe("curves of piecewise functions", () => {
  /** Each piece's ends, and the dots and holes, from −2 to 4. */
  const curve = (node: Node, scope: Scope = {}) => {
    const place = ({ t, v }: { t: number; v: number }) =>
      `(${+t.toFixed(3)}, ${+v.toFixed(3)})`;
    const { pieces, dots, holes } = compileCurve(
      node,
      scope,
      "x",
    )({ x: [-2, 4] }, 0.5);
    return {
      pieces: pieces.map((p) => `${place(p[0]!)} to ${place(p.at(-1)!)}`),
      dots: dots.map(place),
      holes: holes.map(place),
    };
  };

  test.each<[string, Node, string[], string[], string[]]>([
    ["a corner is joined", absolute, ["(-2, 2) to (4, 4)"], [], []],
    [
      "a jump isn't",
      step,
      ["(-2, 0) to (0, 0)", "(0, 1) to (4, 1)"],
      ["(0, 0)"],
      ["(0, 1)"],
    ],
    [
      "a moved point",
      moved,
      ["(-2, 4) to (1, 1)", "(1, 1) to (4, 16)"],
      ["(1, 3)"],
      ["(1, 1)"],
    ],
    [
      "a case narrower than the samples",
      narrow,
      [
        "(-2, 0) to (0.333, 0)",
        "(0.333, 1000) to (0.334, 1000)",
        "(0.334, 0) to (4, 0)",
      ],
      ["(0.333, 0)", "(0.334, 0)"],
      ["(0.333, 1000)", "(0.334, 1000)"],
    ],
    [
      "a pole beside a value",
      reciprocal,
      ["(-2, 1) to (0, 1)", "(0, Infinity) to (4, 0.25)"],
      ["(0, 1)"],
      [],
    ],
    [
      "both ends of a case included",
      piecewise([[x, chain(0, "le", x, "le", 1)]]),
      ["(0, 0) to (1, 1)"],
      ["(0, 0)", "(1, 1)"],
      [],
    ],
    [
      "cut where a break can't be solved for",
      unsolved,
      ["(-2, 0) to (1, 0)", "(1, 1) to (4, 1)"],
      [],
      [],
    ],
  ])("%s", (_, node, pieces, dots, holes) => {
    expect(curve(node)).toEqual({ pieces, dots, holes });
  });

  test("a corner between the samples is a point of its own", () => {
    const third = divide(1, 3);
    const peak = piecewise([[x, lt(x, third)]], subtract(divide(2, 3), x));
    const { pieces, dots } = compileCurve(peak, {}, "x")({ x: [-2, 4] }, 0.5);
    expect(pieces).toHaveLength(1);
    expect(dots).toEqual([]);
    expect(Math.max(...pieces[0]!.map(({ v }) => v))).toBeCloseTo(1 / 3, 12);
  });

  test("a break at a symbol's value", () => {
    const node = piecewise([[1, gt(x, a)]], 0);
    expect(curve(node, { a: 0.5 }).holes).toEqual(["(0.5, 1)"]);
  });

  test("key points of each case, and none made by a jump", () => {
    const keyPoints = (node: Node) =>
      compileKeyPoints(
        node,
        {},
        "x",
      )({ x: [-2, 4] }, 0.1).map(
        ({ kinds, t, v }) =>
          `${kinds.join("+")} (${+t.toFixed(3)}, ${+v.toFixed(3)})`,
      );
    expect(keyPoints(absolute)).toEqual(["start+zero+min (0, 0)"]);
    expect(keyPoints(step)).toEqual(["start (0, 0)"]);
    const parabola = subtract(power(x, 2), 1);
    expect(
      keyPoints(piecewise([[parabola, lt(x, 1)]], subtract(3, x))),
    ).toEqual([
      "zero (-1, 0)",
      "start+min (0, -1)",
      "max (1, 2)",
      "zero (3, 0)",
    ]);
  });
});
