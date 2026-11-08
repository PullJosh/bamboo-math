import {
  add,
  call,
  chain,
  constants,
  decimal,
  divide,
  eq,
  ge,
  gt,
  lambda,
  le,
  lt,
  multiply,
  ne,
  power,
  sqrt,
  symbol,
  system,
  tuple,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { holds } from "./holds.js";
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
    ["sin π = 0", eq(call(constants.sin, constants.pi), 0), {}, true],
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
  ])("%s", (_, node, scope, expected) => {
    expect(holds(node, scope)).toBe(expected);
  });

  test.each<[string, Node, Scope]>([
    ["a side with no value", gt(divide(1, x), 0), { x: 0 }],
    ["a symbol the scope doesn't give", gt(x, 0), {}],
    ["an even root of a negative", ge(sqrt(x), 0), { x: -1 }],
    ["a side that isn't a number", eq(tuple(1, 2), 1), {}],
    [
      "a chain with one side undefined",
      chain(5, "lt", 3, "lt", divide(1, 0)),
      {},
    ],
    ["a system with an undefined relation", system(lt(5, 3), gt(x, 0)), {}],
    ["infinity", gt(constants.infinity, power(10, 300)), {}],
    ["an expression", add(x, 1), { x: 1 }],
  ])("nothing for %s", (_, node, scope) => {
    expect(holds(node, scope)).toBeUndefined();
  });
});
