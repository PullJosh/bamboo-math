import {
  abs,
  add,
  and,
  call,
  chain,
  constants,
  decimal,
  divide,
  fraction,
  eq,
  ge,
  gt,
  lambda,
  le,
  lt,
  multiply,
  ne,
  negate,
  not,
  or,
  power,
  sqrt,
  symbol,
  system,
  tuple,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { compileHolds, holds, relationsOf } from "./holds.js";
import type { Scope } from "./scope.js";

const x = symbol("x");
const y = symbol("y");
const a = symbol("a");
const f = symbol("f");

describe("holds", () => {
  test.each<[string, Node, Scope, boolean]>([
    ["a true equation", eq(add(1, 2), 3), {}, true],
    ["a false equation", eq(add(1, 2), 4), {}, false],
    ["≠", ne(x, 2), { x: 3 }, true],
    ["< below", lt(power(x, 2), 5), { x: 2 }, true],
    ["< at the boundary", lt(power(x, 2), 4), { x: 2 }, false],
    ["≤ at the boundary", le(power(x, 2), 4), { x: 2 }, true],
    ["> above", gt(y, power(x, 2)), { x: 1, y: 2 }, true],
    ["> below", gt(y, power(x, 2)), { x: 2, y: 2 }, false],
    ["≥ at the boundary", ge(y, power(x, 2)), { x: 2, y: 4 }, true],
    [
      "decimals, exactly",
      eq(add(decimal("0.1"), decimal("0.2")), decimal("0.3")),
      {},
      true,
    ],
    [
      "scope numbers, exactly",
      eq(add(x, y), decimal("0.3")),
      { x: 0.1, y: 0.2 },
      true,
    ],
    [
      "exact values beyond floating point",
      gt(add(power(10, 20), 1), power(10, 20)),
      {},
      true,
    ],
    ["an irrational equation", eq(power(sqrt(2), 2), 2), {}, true],
    [
      "an irrational equation, exactly",
      eq(power(sqrt(2), 2), decimal("2.0000001")),
      {},
      false,
    ],
    [
      "two spellings of π/2",
      eq(divide(constants.pi, 2), multiply(fraction(1, 2), constants.pi)),
      {},
      true,
    ],
    ["√2 + √3 > π", gt(add(sqrt(2), sqrt(3)), constants.pi), {}, true],
    [
      "an inexact equation, in floating point",
      eq(multiply(constants.e, constants.e), power(constants.e, 2)),
      {},
      true,
    ],
    ["sin π = 0", eq(call(constants.sin, constants.pi), 0), {}, true],
    ["below ∞", lt(x, constants.infinity), { x: 5 }, true],
    ["below −∞", lt(x, negate(constants.infinity)), { x: 5 }, false],
    ["π > 3", gt(constants.pi, 3), {}, true],
    ["π < 3", lt(constants.pi, 3), {}, false],
    [
      "a definition in the scope",
      ge(multiply(2, a), 6),
      { a: add(x, 1), x: 2 },
      true,
    ],
    [
      "a function in the scope",
      lt(call(f, 3), 10),
      { f: lambda([x], power(x, 2)) },
      true,
    ],
    ["a true chain", chain(1, "lt", x, "le", 3), { x: 3 }, true],
    ["a chain false at one link", chain(1, "lt", x, "le", 3), { x: 4 }, false],
    ["a true system", system(gt(x, 0), lt(y, x)), { x: 2, y: 1 }, true],
    [
      "a system false at one relation",
      system(gt(x, 0), lt(y, x)),
      { x: 2, y: 3 },
      false,
    ],
    ["one of an or", or(lt(x, -1), gt(x, 1)), { x: 2 }, true],
    ["none of an or", or(lt(x, -1), gt(x, 1)), { x: 0 }, false],
    ["all of an and", and(gt(x, 0), lt(x, 5)), { x: 3 }, true],
    ["not all of an and", and(gt(x, 0), lt(x, 5)), { x: 6 }, false],
    ["a not", not(eq(x, 0)), { x: 0 }, false],
    [
      "an or with one side undefined but another true",
      or(gt(x, 0), gt(divide(1, y), 0)),
      { x: 1, y: 0 },
      true,
    ],
    [
      "an and with one side undefined but another false",
      and(gt(x, 0), gt(divide(1, y), 0)),
      { x: -1, y: 0 },
      false,
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(holds(node, scope)).toBe(expected);
  });

  test.each<[string, Node, Scope]>([
    ["a side with no value", gt(divide(1, x), 0), { x: 0 }],
    [
      "a side with no value and an inexact part",
      gt(add(constants.e, divide(1, x)), 0),
      { x: 0 },
    ],
    ["a symbol the scope doesn't give", gt(x, 0), {}],
    ["an even root of a negative", ge(sqrt(x), 0), { x: -1 }],
    ["a side that isn't a number", eq(tuple(1, 2), 1), {}],
    [
      "a chain with one side undefined",
      chain(5, "lt", 3, "lt", divide(1, 0)),
      {},
    ],
    ["a system with an undefined relation", system(lt(5, 3), gt(x, 0)), {}],
    ["an expression", add(x, 1), { x: 1 }],
    [
      "an or with nothing true and one side undefined",
      or(lt(x, 0), gt(divide(1, y), 0)),
      { x: 1, y: 0 },
    ],
    ["a not of an undefined relation", not(gt(divide(1, x), 0)), { x: 0 }],
    ["an and of values", and(x, y), { x: 1, y: 1 }],
  ])("nothing for %s", (_, node, scope) => {
    expect(holds(node, scope)).toBeUndefined();
  });
});

describe("compileHolds", () => {
  const xy = ["x", "y"];

  test.each<[string, Node, Scope, [number, number], boolean | undefined]>([
    ["above a parabola", gt(y, power(x, 2)), {}, [1, 2], true],
    ["below a parabola", gt(y, power(x, 2)), {}, [2, 2], false],
    [
      "≤ at the boundary",
      le(add(power(x, 2), power(y, 2)), 25),
      {},
      [3, 4],
      true,
    ],
    [
      "< at the boundary",
      lt(add(power(x, 2), power(y, 2)), 25),
      {},
      [3, 4],
      false,
    ],
    ["an irrational boundary", eq(power(sqrt(x), 2), y), {}, [2, 2], true],
    [
      "a definition in the scope",
      lt(y, a),
      { a: multiply(2, x) },
      [3, 5],
      true,
    ],
    ["a chain", chain(0, "lt", y, "lt", x), {}, [3, 2], true],
    [
      "a chain false at one link",
      chain(0, "lt", y, "lt", x),
      {},
      [1, 2],
      false,
    ],
    ["a system", system(gt(x, 0), lt(y, x)), {}, [2, 1], true],
    ["an or", or(lt(y, 0), gt(y, x)), {}, [1, 2], true],
    ["an or, neither", or(lt(y, 0), gt(y, x)), {}, [3, 2], false],
    ["a not", not(gt(y, x)), {}, [3, 2], true],
    [
      "an or with a side with no value",
      or(gt(divide(1, x), y), gt(y, 1)),
      {},
      [0, 2],
      true,
    ],
    ["a side with no value", gt(divide(1, x), y), {}, [0, 0], undefined],
    [
      "a side too large for a float, below it",
      lt(y, power(abs(x), divide(1, x))),
      {},
      [-0.005, 1e6],
      true,
    ],
    [
      "a side too large for a float, above it",
      gt(y, power(abs(x), divide(1, x))),
      {},
      [-0.005, 1e6],
      false,
    ],
    [
      "a side that overflows downward",
      lt(y, negate(power(abs(x), divide(1, x)))),
      {},
      [-0.005, -1e6],
      false,
    ],
    ["below ∞", lt(y, constants.infinity), {}, [0, 5], true],
    ["a literal 1/0", lt(y, divide(1, 0)), {}, [0, 5], undefined],
    [
      "division by a 0 from the scope",
      lt(y, divide(x, a)),
      { a: 0 },
      [1, 5],
      undefined,
    ],
    ["1/0 still has no value", lt(y, divide(1, x)), {}, [0, 5], undefined],
    ["an even root of a negative", ge(sqrt(x), y), {}, [-1, 0], undefined],
    ["an expression", add(x, y), {}, [1, 2], undefined],
  ])("%s", (_, node, scope, [xValue, yValue], expected) => {
    expect(compileHolds(node, scope, xy)(xValue, yValue)).toBe(expected);
  });
});

describe("relationsOf", () => {
  // Every relation a condition is made of, which are where it can change.
  test.each<[string, Node, Node[]]>([
    ["a relation", lt(x, 1), [lt(x, 1)]],
    ["a system", system(lt(x, 1), gt(y, 0)), [lt(x, 1), gt(y, 0)]],
    [
      "and, or and not, however nested",
      or(lt(x, -1), and(gt(x, 1), not(eq(y, 0)))),
      [lt(x, -1), gt(x, 1), eq(y, 0)],
    ],
    ["something that isn't a condition", add(x, 1), []],
  ])("%s", (_, condition, expected) => {
    expect(relationsOf(condition)).toEqual(expected);
  });
});
