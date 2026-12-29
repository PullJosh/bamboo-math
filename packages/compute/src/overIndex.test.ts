import {
  add,
  approximate,
  chain,
  constants,
  derivative,
  divide,
  factorial,
  fraction,
  gt,
  interval,
  integer,
  lambda,
  call,
  integral,
  limit,
  multiply,
  ne,
  negate,
  power,
  product,
  rational,
  sqrt,
  subtract,
  summation,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { domain } from "./domain.js";
import { evaluateExact } from "./exact.js";
import { compileFloat, evaluateFloat } from "./float.js";
import { integrate } from "./integrate/index.js";
import { findLimit } from "./limit.js";
import { evaluationProblems, type EvaluationProblem } from "./problems.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";

const f = symbol("f");
const n = symbol("n");
const x = symbol("x");
const { infinity, ln } = constants;

describe("evaluating sums and products over an index", () => {
  test.each<[string, Node, Scope, Node]>([
    ["∑ n²", summation(power(n, 2), n, 1, 5), {}, integer(55)],
    ["∏ n", product(n, n, 1, 5), {}, integer(120)],
    ["one term", summation(n, n, 3, 3), {}, integer(3)],
    ["a sum with no terms", summation(n, n, 1, 0), {}, integer(0)],
    ["a product with no terms", product(n, n, 1, 0), {}, integer(1)],
    ["negative bounds", summation(n, n, -3, 1), {}, integer(-5)],
    ["fractions", summation(divide(1, n), n, 1, 4), {}, rational(25, 12)],
    ["a body without the index", summation(x, n, 1, 4), { x: 3 }, integer(12)],
    [
      "a bound from the scope",
      summation(n, n, 1, x),
      { x: 100 },
      integer(5050),
    ],
    ["the index hides the scope", summation(n, n, 1, 3), { n: 50 }, integer(6)],
    [
      "a bound sees the scope's value for the index's name",
      summation(n, n, 1, n),
      { n: 4 },
      integer(10),
    ],
    [
      "a definition doesn't see the index",
      summation(x, n, 1, 3),
      { x: power(n, 2), n: 10 },
      integer(300),
    ],
    [
      "a function of the index",
      summation(call(f, n), n, 1, 3),
      { f: lambda([x], power(x, 2)) },
      integer(14),
    ],
    [
      "a bound with the index around it",
      summation(summation("k", "k", 1, n), n, 1, 3),
      {},
      integer(10),
    ],
    [
      "the same index inside, the innermost first",
      summation(multiply(n, summation(n, n, 1, 2)), n, 1, 3),
      {},
      integer(18),
    ],
    [
      "a derivative at the index",
      summation(derivative(power(n, 2), n), n, 1, 3),
      {},
      integer(12),
    ],
    ["1,000 terms", summation(n, n, 1, 1000), {}, integer(500500)],
  ])("%s", (_, node, scope, expected) => {
    expect(evaluateExact(node, scope)).toEqual(expected);
    expect(evaluateFloat(node, scope)).toBeCloseTo(evaluateFloat(expected), 9);
  });

  test.each<[string, Node, Node]>([
    [
      "an inexact term",
      summation(divide(1, factorial(n)), n, 0, 20),
      approximate("2.71828182845905", 15),
    ],
    [
      "a fraction too long to be exact",
      summation(divide(1, n), n, 1, 1000),
      approximate("7.48547086055034", 15),
    ],
  ])("%s", (name, node, expected) => {
    const value = evaluateExact(node)!;
    expect(evaluateFloat(value)).toBeCloseTo(evaluateFloat(expected), 12);
    expect(value.kind).toBe(name.startsWith("a ") ? "approximate" : "rational");
  });

  test.each<[string, Node, Scope]>([
    ["a bound that isn't whole", summation(n, n, 1, fraction(5, 2)), {}],
    ["a term with no value", summation(divide(1, n), n, -1, 1), {}],
    [
      "a term with no value after an inexact one",
      summation(call(ln, subtract(3, n)), n, 1, 3),
      {},
    ],
    ["a bound with no value", summation(n, n, 1, x), {}],
    ["too many terms", summation(n, n, 1, 10_001), {}],
  ])("%s has no value", (_, node, scope) => {
    expect(evaluateExact(node, scope)).toBeUndefined();
    expect(evaluateFloat(node, scope)).not.toSatisfy(Number.isFinite);
  });

  test("compiled, with the variable in a term or a bound", () => {
    const taylor = compileFloat(summation(power(x, n), n, 0, 3));
    expect([0, 1, 2].map(taylor)).toEqual([1, 4, 15]);
    const triangular = compileFloat(summation(n, n, 1, x));
    expect([0, 1, 4, 4.5].map(triangular)).toEqual([0, 1, 10, NaN]);
    const hidden = compileFloat(summation(x, x, 1, x));
    expect(hidden(4)).toBe(10);
  });
});

test.each<[string, Node, Scope, readonly string[], EvaluationProblem[]]>([
  ["nothing wrong", summation(n, n, 1, 5), {}, [], []],
  [
    "an unknown symbol in the body",
    summation(multiply(n, x), n, 1, 5),
    {},
    [],
    [{ kind: "unknown", symbol: x }],
  ],
  [
    "the index in its own bound",
    product(n, n, 1, n),
    {},
    [],
    [{ kind: "unknown", symbol: n }],
  ],
  [
    "a geometric sum to infinity, which has a value at some x",
    summation(power(x, n), n, 0, infinity),
    {},
    ["x"],
    [],
  ],
  [
    "a bound that isn't whole",
    summation(n, n, 1, fraction(5, 2)),
    {},
    [],
    [{ kind: "notANumber", node: summation(n, n, 1, fraction(5, 2)) }],
  ],
  ["a bound with a variable", summation(n, n, 1, x), { x: 0.5 }, ["x"], []],
  [
    "a bound defined by a variable",
    summation(n, n, 1, "k"),
    { k: x, x: 0.5 },
    ["x"],
    [],
  ],
  [
    "too many terms",
    summation(n, n, 1, 10_001),
    {},
    [],
    [{ kind: "tooLarge", node: summation(n, n, 1, 10_001) }],
  ],
])("problems: %s", (_, node, scope, variables, expected) => {
  expect(evaluationProblems(node, scope, { variables })).toEqual(expected);
});

describe("operations that read a sum's terms", () => {
  const poles = summation(divide(1, subtract(x, n)), n, 1, 2);

  test("restrictions, of each term", () => {
    expect(restrictions(poles)).toEqual([
      ne(subtract(x, 1), 0),
      ne(subtract(x, 2), 0),
    ]);
    expect(restrictions(product(call(ln, x), n, 1, 3))).toEqual([gt(x, 0)]);
  });

  test("a definition isn't captured by the index", () => {
    // a is n·x, so the sum is 3nx, and not x + 2x + 3x.
    const node = divide(1, subtract(summation("a", n, 1, 3), 6));
    const scope = { a: multiply(n, x) };
    const compiled = compileFloat(node, { ...scope, n: 5 });
    expect(compiled(1)).toBeCloseTo(1 / 9);
    const [restriction] = restrictions(node, scope);
    const left = restriction!.operands[0]!;
    expect(evaluateFloat(left, { n: 5, x: 1 })).toBe(9);
  });

  test("a long sum keeps a definition from being captured too", () => {
    const node = divide(1, summation("a", n, 1, 200));
    const [restriction] = restrictions(node, { a: multiply(n, x) });
    const left = restriction!.operands[0]!;
    expect(evaluateFloat(left, { n: 5, x: 1 })).toBe(1000);
  });

  test("a limit", () => {
    const found = findLimit(limit(summation(power(x, n), n, 1, 3), x, 2));
    expect(found.value).toEqual(integer(14));
  });

  test("a derivative", () => {
    const node = derivative(summation(power(x, n), n, 1, 3), x);
    expect(evaluateFloat(node, { x: 2 })).toBe(17);
  });

  test("an integral", () => {
    const node = integral(summation(power(x, n), n, 1, 3), x, 0, 1);
    expect(evaluateExact(node)).toEqual(rational(13, 12));
    expect(integrate(poles, x, { from: 0, to: 3 }).problem).toEqual({
      kind: "diverges",
    });
  });

  test("an integral of a sum too long to write out isn't guessed", () => {
    const long = summation(divide(1, subtract(x, n)), n, 1, 200);
    expect(integrate(long, x, { from: 0, to: 300 }).problem).toEqual({
      kind: "unknown",
    });
  });
});

describe("geometric sums to infinity", () => {
  const series = (body: Node, from: Node | number = 0) =>
    summation(body, n, from, infinity);
  const half = fraction(1, 2);

  test.each<[string, Node, Scope, Node]>([
    ["1/2ⁿ", series(divide(1, power(2, n))), {}, integer(2)],
    ["a fraction to the n", series(power(half, n)), {}, integer(2)],
    ["2⁻ⁿ", series(power(2, negate(n))), {}, integer(2)],
    ["a negative ratio", series(power(negate(half), n)), {}, rational(2, 3)],
    [
      "a first term that isn't 1, from 1",
      series(multiply(3, power(fraction(1, 10), n)), 1),
      {},
      rational(1, 3),
    ],
    [
      "n in two powers",
      series(divide(power(2, n), power(3, add(n, 1)))),
      {},
      integer(1),
    ],
    [
      "a multiple of n in the power",
      series(power(half, multiply(2, subtract(n, 1))), 1),
      {},
      rational(4, 3),
    ],
    [
      "a root of a power",
      series(sqrt(power(fraction(1, 4), n))),
      {},
      integer(2),
    ],
    ["a symbol's value", series(power("r", n)), { r: half }, integer(2)],
    [
      "a function's value",
      series(call(f, n)),
      { f: lambda([x], power(half, x)) },
      integer(2),
    ],
    [
      "a bound the scope gives as infinity",
      summation(power(half, n), n, 0, "k"),
      { k: infinity },
      integer(2),
    ],
    ["a ratio of 0", series(power(0, n)), {}, integer(1)],
    [
      "terms that are all 0",
      series(multiply(x, power(2, n))),
      { x: 0 },
      integer(0),
    ],
    [
      "inside another sum",
      summation(series(divide("k", power(2, n))), "k", 1, 3),
      {},
      integer(12),
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(evaluateExact(node, scope)).toEqual(expected);
    expect(evaluateFloat(node, scope)).toBeCloseTo(evaluateFloat(expected), 9);
    expect(evaluationProblems(node, scope)).toEqual([]);
  });

  test("an inexact ratio gives an approximate value", () => {
    const value = evaluateExact(series(power(constants.e, negate(n))))!;
    expect(value.kind).toBe("approximate");
    expect(evaluateFloat(value)).toBeCloseTo(1 / (1 - Math.exp(-1)), 12);
  });

  test.each<[string, Node, Scope]>([
    ["a ratio over 1", series(power(2, n)), {}],
    ["a ratio of 1", series(integer(3)), {}],
    ["a ratio of −1", series(power(-1, n)), {}],
    ["a ratio from the scope", series(power("r", n)), { r: -2 }],
    [
      "a ratio that rounds to under 1",
      series(
        power(
          add(
            power(call(constants.sin, 1), 2),
            power(call(constants.cos, 1), 2),
          ),
          n,
        ),
      ),
      {},
    ],
  ])("%s diverges", (_, node, scope) => {
    expect(evaluateExact(node, scope)).toBeUndefined();
    expect(evaluateFloat(node, scope)).toBeNaN();
    expect(evaluationProblems(node, scope)).toEqual([
      { kind: "diverges", node },
    ]);
  });

  test.each<[string, Node]>([
    ["the harmonic series", series(divide(1, n), 1)],
    ["1/n², which converges", series(divide(1, power(n, 2)), 1)],
    ["1/n!, which converges", series(divide(1, factorial(n)))],
    ["n/2ⁿ, which converges", series(divide(n, power(2, n)))],
    ["1/2^(n²)", series(power(half, power(n, 2)))],
    ["nⁿ", series(power(n, n), 1)],
    ["a product to infinity", product(power(half, n), n, 0, infinity)],
  ])("%s isn't guessed", (_, node) => {
    expect(evaluateExact(node)).toBeUndefined();
    expect(evaluateFloat(node)).toBeNaN();
    expect(evaluationProblems(node)).toEqual([{ kind: "notANumber", node }]);
  });

  test("terms with no value give the sum none", () => {
    const nothing = [
      series(divide(power(0, n), power(0, n))),
      series(power(fraction(-1, 4), divide(n, 2))),
      series(power(half, n), half),
    ];
    for (const node of nothing) {
      expect(evaluateExact(node)).toBeUndefined();
      expect(evaluateFloat(node)).toBeNaN();
    }
  });

  test("a graph has a value only where the ratio is under 1", () => {
    const node = series(power(x, n));
    expect([0, 0.5, -0.5, 1, -1, 2].map(compileFloat(node))).toEqual([
      1,
      2,
      1 / 1.5,
      NaN,
      NaN,
      NaN,
    ]);
    expect(restrictions(node)).toEqual([chain(-1, "lt", x, "lt", 1)]);
    expect(domain(node).set).toEqual(interval("(", -1, 1, ")"));
  });

  test("a definition isn't captured by the index", () => {
    // f(x) = nˣ with the scope's n, a half. It isn't worked out, but nor is
    // it taken for the index.
    const scope = { f: lambda([x], power(n, x)), n: 0.5 };
    const compiled = compileFloat(series(call(f, n)), scope);
    expect(compiled(0)).toBeNaN();
  });
});

test("a sum of terms with x in them adds up to what they do written out", () => {
  const sum = summation(sqrt(add(x, n)), n, 1, 2);
  const written = add(sqrt(add(x, 1)), sqrt(add(x, 2)));
  expect(compileFloat(sum)(2)).toBeCloseTo(compileFloat(written)(2));
});
