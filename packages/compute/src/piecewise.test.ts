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
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { domain } from "./domain.js";
import { evaluateExact } from "./exact.js";
import { compileFloat, evaluateFloat } from "./float.js";
import { integrate } from "./integrate/index.js";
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
    [
      "a derivative, which isn't worked out yet",
      derivative(absolute, x),
      { x: 1 },
      [notANumber(derivative(absolute, x))],
    ],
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

// Until its breaks are found, nothing is said about one that depends on them.
describe("what isn't worked out yet", () => {
  // Quadrature would step over a case this narrow.
  const narrow = piecewise(
    [[1000, chain(fraction(1, 3), "lt", x, "lt", fraction(1001, 3000))]],
    0,
  );

  test("an integral", () => {
    const node = integral(narrow, x, 0, 3);
    expect(integrate(node).problem).toEqual({ kind: "unknown" });
    expect(evaluateFloat(node)).toBe(NaN);
  });

  test("a limit", () => {
    const node = limit(step, x, 0);
    expect(findLimit(node).problem).toEqual({ kind: "unknown" });
  });

  test("a domain", () => {
    const node = subtract(sqrt(x), call(f, x));
    expect(domain(node, { f: lambda([x], step) }).problem).toMatchObject({
      kind: "inside",
      node: step,
    });
  });

  test("one without the variable is a constant", () => {
    const constant = piecewise([[2, gt(a, 0)]], 0);
    const scope = { a: 1 };
    const area = integral(multiply(constant, x), x, 0, 3);
    expect(evaluateExact(area, scope)).toEqual(integer(9));
    expect(evaluateExact(limit(constant, x, 0), scope)).toEqual(integer(2));
    expect(domain(constant, scope).set).toEqual(constants.reals ?? undefined);
  });
});
