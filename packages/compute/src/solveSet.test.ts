import {
  abs,
  sign,
  add,
  call,
  chain,
  constants,
  divide,
  emptySet,
  eq,
  fraction,
  ge,
  gt,
  le,
  lt,
  multiply,
  ne,
  power,
  root,
  setBuilder,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import type { Scope } from "./scope.js";
import { elementsBetween, solveSet } from "./solveSet.js";

const x = symbol("x");
const k = symbol("k");
const a = symbol("a");
const { pi } = constants;
const sin = (u: Node) => call(constants.sin, u);
const cos = (u: Node) => call(constants.cos, u);
const tan = (u: Node) => call(constants.tan, u);

/** Each solution in the range, rounded to 9 places. */
function solutionsBetween(
  equation: Node,
  from: number,
  to: number,
  scope: Scope = {},
) {
  const { set } = solveSet(equation, "x");
  if (!set) return undefined;
  return elementsBetween(set, scope, from, to)?.map(
    ({ at }) => Math.round(at * 1e9) / 1e9 + 0,
  );
}

const r = (n: number) => Math.round(n * 1e9) / 1e9 + 0;
const π = Math.PI;

describe("solveSet", () => {
  test.each<[string, Node, number, number, number[]]>([
    ["a linear equation", eq(subtract(multiply(2, x), 4), 0), -10, 10, [2]],
    ["a quadratic", eq(subtract(power(x, 2), 4), 0), -10, 10, [-2, 2]],
    ["sin x = 0", eq(sin(x), 0), -4, 4, [r(-π), 0, r(π)]],
    ["cos x = 0", eq(cos(x), 0), -4, 4, [r(-π / 2), r(π / 2)]],
    ["sin x = 1", eq(sin(x), 1), -7, 7, [r((-3 * π) / 2), r(π / 2)]],
    [
      "sin x = ½",
      eq(sin(x), fraction(1, 2)),
      0,
      7,
      [r(π / 6), r((5 * π) / 6), r((13 * π) / 6)],
    ],
    ["cos x = 1", eq(cos(x), 1), -7, 7, [r(-2 * π), 0, r(2 * π)]],
    [
      "cos 2x = 0",
      eq(cos(multiply(2, x)), 0),
      0,
      4,
      [r(π / 4), r((3 * π) / 4), r((5 * π) / 4)],
    ],
    ["tan x = 1", eq(tan(x), 1), 0, 4, [r(π / 4), r((5 * π) / 4)]],
    ["the value on the left", eq(0, sin(x)), -1, 4, [0, r(π)]],
    ["|cos x| = 0", eq(abs(cos(x)), 0), -2, 2, [r(-π / 2), r(π / 2)]],
    ["sign x = 0", eq(sign(x), 0), -4, 4, [0]],
    ["sin²x = 0", eq(power(sin(x), 2), 0), -4, 4, [r(-π), 0, r(π)]],
    ["x³ = 0", eq(power(x, 3), 0), -4, 4, [0]],
    ["√(x − 1) = 0", eq(sqrt(subtract(x, 1)), 0), -4, 4, [1]],
    ["the cube root of x is 0", eq(root(x, 3), 0), -4, 4, [0]],
    ["the xth root of x is never 0", eq(root(x, x), 0), -4, 4, []],
    ["a −2nd root is never 0", eq(root(x, -2), 0), -4, 4, []],
    ["x⁻² is never 0", eq(power(x, -2), 0), -4, 4, []],
    ["x⁰ is never 0", eq(power(x, 0), 0), -4, 4, []],
    ["xˣ is never 0", eq(power(x, x), 0), -4, 4, []],
    ["x sin x = 0", eq(multiply(x, sin(x)), 0), -4, 4, [r(-π), 0, r(π)]],
    ["sin x = 2 has none", eq(sin(x), 2), -10, 10, []],
    [
      "sin x / x = 0 leaves out 0, where it has no value",
      eq(divide(sin(x), x), 0),
      -4,
      4,
      [r(-π), r(π)],
    ],
    ["1/(x − 2) = 0 has none", eq(divide(1, subtract(x, 2)), 0), -4, 4, []],
    ["x³ − 8 = 0, by factoring", eq(subtract(power(x, 3), 8), 0), -4, 4, [2]],
    ["x³ = x, by factoring", eq(power(x, 3), x), -4, 4, [-1, 0, 1]],
    [
      "x⁴ − 5x² + 4 = 0, by factoring",
      eq(add(subtract(power(x, 4), multiply(5, power(x, 2))), 4), 0),
      -4,
      4,
      [-2, -1, 1, 2],
    ],
  ])("%s", (_, equation, from, to, expected) => {
    expect(solutionsBetween(equation, from, to)).toEqual(expected);
  });

  test("cos x = 0 is a set-builder over the integers", () => {
    expect(solveSet(eq(cos(x), 0), "x").set).toEqual(
      setBuilder(add(divide(pi, 2), multiply(k, pi)), [
        [k, constants.integers],
      ]),
    );
  });

  test("the integer is renamed when k is taken", () => {
    const { set } = solveSet(eq(sin(subtract(x, k)), 0), "x");
    expect(set?.kind === "setBuilder" && set.bindings[0]!.variable).toEqual(
      symbol("k", 1),
    );
  });

  test("a parameter is valued from the scope", () => {
    const equation = eq(sin(subtract(x, a)), 0);
    expect(solutionsBetween(equation, 0, 5, { a: 1 })).toEqual([1, r(1 + π)]);
  });

  test.each<[string, Node, string]>([
    [
      "a quadratic's solutions",
      eq(add(subtract(power(x, 2), multiply(5, x)), 6), 0),
      "{2, 3}",
    ],
    [
      "a factored cubic's solutions",
      eq(subtract(power(x, 3), x), 0),
      "{-1, 0, 1}",
    ],
  ])("%s are in increasing order", (_, equation, expected) => {
    expect(toDebugString(solveSet(equation, "x").set!)).toBe(expected);
  });

  test("an equation that's false whatever x is has no solutions", () => {
    expect(solveSet(eq(1, 0), "x")).toEqual({ set: emptySet(), where: [] });
  });

  test("an equation that's true whatever x is is still a problem", () => {
    expect(solveSet(eq(1, 1), "x").problem).toEqual({ kind: "noVariable" });
  });

  test("a set-builder leaves out where the equation has no value", () => {
    expect(solveSet(eq(divide(sin(x), x), 0), "x").set).toEqual(
      setBuilder(multiply(k, pi), [[k, constants.integers]], [ne(k, 0)]),
    );
  });

  test("only the real root of a cube is given", () => {
    expect(toDebugString(solveSet(eq(power(x, 3), 8), "x").set!)).toBe("{2}");
  });

  test("what solveFor can't solve inside a function is a problem", () => {
    expect(solveSet(eq(sin(add(power(x, 3), x)), 0), "x").problem).toEqual({
      kind: "degree",
      degree: 3,
    });
  });
});

describe("solveSet on inequalities", () => {
  test.each<[string, Node, string]>([
    ["between the roots", lt(power(x, 2), 4), "(-2, 2)"],
    ["outside the roots", ge(power(x, 2), 4), "(-∞, -2] ∪ [2, ∞)"],
    ["a chain", chain(1, "lt", add(multiply(2, x), 3), "le", 7), "(-1, 2]"],
    ["past a pole", gt(divide(1, x), 0), "(0, ∞)"],
    [
      "up to a pole, from a root",
      le(divide(add(x, 1), subtract(x, 2)), 0),
      "[-1, 2)",
    ],
    [
      "from the edge of the domain",
      le(divide(subtract(x, 1), sqrt(x)), 0),
      "(0, 1]",
    ],
    ["one point", le(power(x, 2), 0), "{0}"],
    ["no points", lt(power(x, 2), 0), "∅"],
    ["every number", gt(add(power(x, 2), 1), 0), "ℝ"],
    ["all but one point", ne(x, 3), "(-∞, 3) ∪ (3, ∞)"],
    [
      "a double root it doesn't change sign at",
      ge(multiply(power(subtract(x, 1), 2), add(x, 2)), 0),
      "[-2, ∞)",
    ],
    [
      "an isolated point beside an interval",
      ge(multiply(power(x, 2), subtract(x, 1)), 0),
      "{0} ∪ [1, ∞)",
    ],
    ["a jump", ge(sign(x), 0), "[0, ∞)"],
    ["exact boundaries", lt(power(x, 2), 3), "(-root(3, 2), root(3, 2))"],
  ])("%s", (_, inequality, expected) => {
    const solving = solveSet(inequality, "x");
    expect(solving.problem).toBeUndefined();
    expect(toDebugString(solving.set!)).toBe(expected);
    expect(solving.where).toEqual([]);
  });

  test.each<[string, Node, string]>([
    [
      "boundary points that go on forever",
      lt(sin(x), fraction(1, 2)),
      "endless",
    ],
    [
      "a boundary that depends on another symbol",
      lt(multiply(a, x), 1),
      "otherSymbols",
    ],
    [
      "a boundary that can't be solved for",
      lt(sin(add(power(x, 3), x)), 0),
      "degree",
    ],
  ])("%s is a problem", (_, inequality, kind) => {
    expect(solveSet(inequality, "x").problem?.kind).toBe(kind);
  });
});

describe("elementsBetween", () => {
  test("each element is exact, in one spelling", () => {
    const { set } = solveSet(eq(cos(x), 0), "x");
    const exact = elementsBetween(set!, {}, -5, 5)!.map((e) =>
      toDebugString(e.exact),
    );
    expect(exact).toEqual(["-(3π / 2)", "-(π / 2)", "π / 2", "3π / 2"]);
  });

  test("a set-builder that isn't evenly spaced can't be listed", () => {
    // x² = kπ gives x = ±√(kπ).
    expect(solutionsBetween(eq(sin(power(x, 2)), 0), -4, 4)).toBeUndefined();
  });

  test("more than the limit can't be listed", () => {
    expect(solutionsBetween(eq(sin(x), 0), -1e6, 1e6)).toBeUndefined();
  });
});
