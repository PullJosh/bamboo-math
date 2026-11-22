import {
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
  power,
  rational,
  root,
  sign,
  sqrt,
  symbol,
  type Approximate,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { evaluateExact } from "./exact.js";
import type { Scope } from "./scope.js";

const x = symbol("x");
const f = symbol("f");
const a = symbol("a");
const pi = constants.pi;

describe("evaluateExact", () => {
  test.each<[string, Node, Scope, Node]>([
    [
      "a sum of fractions",
      add(fraction(1, 3), fraction(2, 3)),
      {},
      rational(1),
    ],
    ["a decimal", multiply(decimal("0.1"), 3), {}, rational(3, 10)],
    ["sin 0", call(constants.sin, 0), {}, rational(0)],
    ["sin π/6", call(constants.sin, divide(pi, 6)), {}, rational(1, 2)],
    ["cos π", call(constants.cos, pi), {}, rational(-1)],
    ["cos π/2", call(constants.cos, divide(pi, 2)), {}, rational(0)],
    [
      "sin of a large multiple of π",
      call(constants.sin, multiply(fraction(-17, 6), pi)),
      {},
      rational(-1, 2),
    ],
    [
      "tan 3π/4",
      call(constants.tan, multiply(fraction(3, 4), pi)),
      {},
      rational(-1),
    ],
    ["sec 0", call(constants.sec, 0), {}, rational(1)],
    ["cot π/2", call(constants.cot, divide(pi, 2)), {}, rational(0)],
    ["sin of a scope value", call(constants.sin, x), { x: 0 }, rational(0)],
    ["exp 0", call(constants.exp, 0), {}, rational(1)],
    ["ln 1", call(constants.ln, 1), {}, rational(0)],
    ["log 1000", call(constants.log, 1000), {}, rational(3)],
    ["log₂ 1/8", call(constants.log, fraction(1, 8), 2), {}, rational(-3)],
    ["arctan 0", call(constants.arctan, 0), {}, rational(0)],
    ["arccos 1", call(constants.arccos, 1), {}, rational(0)],
    ["sinh 0", call(constants.sinh, 0), {}, rational(0)],
    ["cosh 0", call(constants.cosh, 0), {}, rational(1)],
    ["tanh 0", call(constants.tanh, 0), {}, rational(0)],
    ["sech 0", call(constants.sech, 0), {}, rational(1)],
    ["a quotient", divide(1, 3), {}, rational(1, 3)],
    [
      "a negation and absolute value",
      negate(fraction(-2, 5)),
      {},
      rational(2, 5),
    ],
    ["an integer power", power(fraction(2, 3), 3), {}, rational(8, 27)],
    ["a negative power", power(2, -3), {}, rational(1, 8)],
    ["zero to the zero", power(0, 0), {}, rational(1)],
    ["an exact square root", sqrt(fraction(4, 9)), {}, rational(2, 3)],
    ["an odd root of a negative", root(-8, 3), {}, rational(-2)],
    ["a rational power", power(8, fraction(2, 3)), {}, rational(4)],
    [
      "a rational power of a negative",
      power(-8, fraction(1, 3)),
      {},
      rational(-2),
    ],
    ["the sign of a negative", sign(fraction(-2, 5)), {}, rational(-1)],
    ["the sign of 0", sign(0), {}, rational(0)],
    ["a factorial", factorial(20), {}, rational("2432902008176640000")],
    [
      "beyond floating point",
      add(power(10, 20), 1),
      {},
      rational("100000000000000000001"),
    ],
    [
      "a number in the scope, as written",
      multiply(x, 3),
      { x: 0.1 },
      rational(3, 10),
    ],
    ["a definition", multiply(a, 2), { a: fraction(1, 4) }, rational(1, 2)],
    [
      "a function",
      call(f, fraction(1, 2)),
      { f: lambda([x], power(x, 2)) },
      rational(1, 4),
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(evaluateExact(node, scope)).toEqual(expected);
  });

  test.each<[string, Node, Scope, Approximate]>([
    ["an irrational root", sqrt(2), {}, approximate("1.4142135623730951", 15)],
    ["π", constants.pi, {}, approximate("3.141592653589793", 15)],
    [
      "sin where it's irrational",
      call(constants.sin, 1),
      {},
      approximate("0.8414709848078965", 15),
    ],
    [
      "an approximate number",
      multiply(approximate("3.14", 3), 2),
      {},
      approximate("6.28", 3),
    ],
    [
      "an irrational definition",
      add(a, 1),
      { a: sqrt(2) },
      approximate("2.414213562373095", 15),
    ],
    [
      "a power too large to work out exactly",
      power(add(1, divide(1, power(10, 9))), power(10, 9)),
      {},
      approximate("2.7182820520115603", 15),
    ],
    [
      "a negative irrational",
      negate(sqrt(2)),
      {},
      approximate("-1.4142135623730951", 15),
    ],
    [
      "a large irrational, written in scientific notation",
      multiply(constants.pi, power(10, 21)),
      {},
      {
        ...approximate("3141592653589793000000", 15),
        style: { notation: "scientific" },
      },
    ],
    [
      "a small irrational, written in scientific notation",
      divide(constants.pi, power(10, 7)),
      {},
      {
        ...approximate("0.0000003141592653589793", 15),
        style: { notation: "scientific" },
      },
    ],
  ])("%s is approximate", (_, node, scope, expected) => {
    expect(evaluateExact(node, scope)).toEqual(expected);
  });

  test.each<[string, Node, Scope]>([
    ["infinity", constants.infinity, {}],
    ["division by zero", divide(1, 0), {}],
    ["zero to a negative power", power(0, -1), {}],
    ["an even root of a negative", sqrt(-4), {}],
    ["a factorial of a fraction", factorial(fraction(1, 2)), {}],
    ["a symbol the scope doesn't give", x, {}],
    ["a non-finite number in the scope", x, { x: Infinity }],
    ["a circular definition", a, { a: add(a, 1) }],
    ["an equation", eq(1, 1), {}],
    [
      "an irrational value with no real value after it",
      add(sqrt(2), sqrt(-1)),
      {},
    ],
    ["a power too large to work out at all", power(2, power(10, 9)), {}],
    ["tan π/2", call(constants.tan, divide(pi, 2)), {}],
    ["ln 0", call(constants.ln, 0), {}],
    ["csch 0", call(constants.csch, 0), {}],
    ["coth 0", call(constants.coth, 0), {}],
  ])("%s has no value", (_, node, scope) => {
    expect(evaluateExact(node, scope)).toBeUndefined();
  });
});
