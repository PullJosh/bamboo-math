import {
  add,
  call,
  chain,
  constants,
  divide,
  fraction,
  gt,
  ge,
  lambda,
  multiply,
  ne,
  negate,
  power,
  root,
  sqrt,
  subtract,
  symbol,
  type Node,
  type Relation,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";

const x = symbol("x");
const t = symbol("t");
const a = symbol("a");
const f = symbol("f");
const g = symbol("g");

describe("restrictions", () => {
  test.each([2, 3, -2, -3, 4, 5])(
    "the %ith root needs what the power of its reciprocal needs",
    (n) => {
      expect(restrictions(root(x, n))).toEqual(
        restrictions(power(x, fraction(1, n))),
      );
    },
  );

  test.each<[string, Node, Scope, Relation[]]>([
    ["a polynomial has none", add(power(x, 2), 1), {}, []],
    ["a denominator", divide(1, x), {}, [ne(x, 0)]],
    ["x²/x", divide(power(x, 2), x), {}, [ne(x, 0)]],
    [
      "a denominator with a parameter",
      divide(1, subtract(x, a)),
      { a: 2 },
      [ne(subtract(x, a), 0)],
    ],
    ["a square root", sqrt(x), {}, [ge(x, 0)]],
    ["an odd root has none", root(x, 3), {}, []],
    ["a fourth root", root(subtract(x, 1), 4), {}, [ge(subtract(x, 1), 0)]],
    ["a negative square root", root(x, -2), {}, [gt(x, 0)]],
    ["a negative cube root", root(x, -3), {}, [ne(x, 0)]],
    ["the xth root of x", root(x, x), {}, [gt(x, 0)]],
    [
      "an index with x in it",
      root(2, subtract(x, 1)),
      {},
      [ne(subtract(x, 1), 0)],
    ],
    ["a negative power", power(x, -2), {}, [ne(x, 0)]],
    ["a power of ½", power(x, divide(1, 2)), {}, [ge(x, 0)]],
    ["a power of −½", power(x, negate(divide(1, 2))), {}, [gt(x, 0)]],
    ["a power of ⅓ has none", power(x, fraction(1, 3)), {}, []],
    ["a power of 1 ÷ 3 has none", power(x, divide(1, 3)), {}, []],
    ["a power of −1 ÷ 3", power(x, divide(-1, 3)), {}, [ne(x, 0)]],
    ["a power of 1 ÷ 2", power(x, divide(1, 2)), {}, [ge(x, 0)]],
    ["a power given as ⅓", power(x, a), { a: fraction(1, 3) }, []],
    ["a power given as ½", power(x, a), { a: 0.5 }, [ge(x, 0)]],
    ["x to the x", power(x, x), {}, [gt(x, 0)]],
    ["a constant to the x has none", power(2, x), {}, []],
    ["ln", call(constants.ln, x), {}, [gt(x, 0)]],
    ["log", call(constants.log, x), {}, [gt(x, 0)]],
    ["a logarithm's base", call(constants.log, 8, x), {}, [gt(x, 0), ne(x, 1)]],
    ["tan", call(constants.tan, x), {}, [ne(call(constants.cos, x), 0)]],
    ["cot", call(constants.cot, x), {}, [ne(call(constants.sin, x), 0)]],
    ["arcsin", call(constants.arcsin, x), {}, [chain(-1, "le", x, "le", 1)]],
    ["nested, inner first", divide(1, sqrt(x)), {}, [ge(x, 0), ne(sqrt(x), 0)]],
    [
      "a function's body, with its argument put in",
      call(f, multiply(2, x)),
      { f: lambda([t], divide(1, t)) },
      [ne(multiply(2, x), 0)],
    ],
    [
      "a function calling a function",
      call(g, x),
      {
        f: lambda([t], sqrt(t)),
        g: lambda([t], call(f, subtract(t, 1))),
      },
      [ge(subtract(x, 1), 0)],
    ],
    ["a definition using x", divide(1, a), { a: x }, [ne(x, 0)]],
    ["none without the variable", divide(x, a), { a: 3 }, []],
    ["the same one once", add(divide(1, x), divide(2, x)), {}, [ne(x, 0)]],
    ["a definition of itself", divide(1, a), { a: a }, []],
  ])("%s", (_, node, scope, expected) => {
    expect(restrictions(node, scope, "x")).toEqual(expected);
  });
});
