import {
  add,
  approximate,
  abs,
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
  subtract,
  symbol,
  validate,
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

  test.each<[string, Node, Scope, Node]>([
    ["√2·√2", multiply(sqrt(2), sqrt(2)), {}, rational(2)],
    ["(√2)²", power(sqrt(2), 2), {}, rational(2)],
    ["√8", sqrt(8), {}, multiply(2, sqrt(2))],
    ["√(1/2)", sqrt(fraction(1, 2)), {}, divide(sqrt(2), 2)],
    ["sin π/4", call(constants.sin, divide(pi, 4)), {}, divide(sqrt(2), 2)],
    [
      "cos 5π/6",
      call(constants.cos, multiply(fraction(5, 6), pi)),
      {},
      negate(divide(sqrt(3), 2)),
    ],
    ["tan π/6", call(constants.tan, divide(pi, 6)), {}, divide(sqrt(3), 3)],
    ["arcsin ½", call(constants.arcsin, fraction(1, 2)), {}, divide(pi, 6)],
    [
      "arccos −√2/2",
      call(constants.arccos, negate(divide(sqrt(2), 2))),
      {},
      divide(multiply(3, pi), 4),
    ],
    ["arctan −1", call(constants.arctan, -1), {}, negate(divide(pi, 4))],
    ["π", pi, {}, pi],
    ["½π, written π/2", multiply(fraction(1, 2), pi), {}, divide(pi, 2)],
    [
      "−½π, written −π/2",
      multiply(fraction(-1, 2), pi),
      {},
      negate(divide(pi, 2)),
    ],
    ["2/π", divide(2, pi), {}, divide(2, pi)],
    ["3/(2π)", divide(3, multiply(2, pi)), {}, divide(3, multiply(2, pi))],
    ["π²/4", power(divide(pi, 2), 2), {}, divide(power(pi, 2), 4)],
    [
      "π√2/4",
      divide(multiply(sqrt(2), pi), 4),
      {},
      divide(multiply(pi, sqrt(2)), 4),
    ],
    ["√2 + 1, rational first", add(sqrt(2), 1), {}, add(1, sqrt(2))],
    ["1 − √2", subtract(1, sqrt(2)), {}, add(1, negate(sqrt(2)))],
    ["π + √3 + 2, in order", add(pi, sqrt(3), 2), {}, add(2, sqrt(3), pi)],
    ["(1 + √2)²", power(add(1, sqrt(2)), 2), {}, add(3, multiply(2, sqrt(2)))],
    ["|1 − √2|", abs(subtract(1, sqrt(2))), {}, add(-1, sqrt(2))],
    ["the sign of 1 − √2", sign(subtract(1, sqrt(2))), {}, rational(-1)],
    ["an irrational definition", add(a, 1), { a: sqrt(2) }, add(1, sqrt(2))],
    [
      "a function of an irrational",
      call(f, sqrt(3)),
      { f: lambda([x], power(x, 2)) },
      rational(3),
    ],
  ])("%s is exact", (_, node, scope, expected) => {
    expect(evaluateExact(node, scope)).toEqual(expected);
  });

  test("every exact value writes as a valid struct", () => {
    for (const node of [
      add(1, sqrt(2)),
      multiply(fraction(-1, 2), pi),
      divide(3, multiply(2, pi)),
      power(add(1, sqrt(2)), 3),
      call(constants.cos, multiply(fraction(5, 6), pi)),
    ]) {
      expect(validate(evaluateExact(node)!)).toEqual([]);
    }
  });

  test.each<[string, Node, Scope, Approximate]>([
    ["a cube root", root(2, 3), {}, approximate("1.2599210498948732", 15)],
    ["e", constants.e, {}, approximate("2.718281828459045", 15)],
    [
      "sin where it's irrational",
      call(constants.sin, 1),
      {},
      approximate("0.8414709848078965", 15),
    ],
    [
      "sin π/5, which isn't in the table",
      call(constants.sin, divide(pi, 5)),
      {},
      approximate("0.5877852522924731", 15),
    ],
    [
      "a sum in a denominator",
      divide(1, add(1, sqrt(2))),
      {},
      approximate("0.4142135623730951", 15),
    ],
    [
      "an approximate number",
      multiply(approximate("3.14", 3), 2),
      {},
      approximate("6.28", 3),
    ],
    [
      "a power too large to work out exactly",
      power(add(1, divide(1, power(10, 9))), power(10, 9)),
      {},
      approximate("2.7182820520115603", 15),
    ],
    [
      "a negative cube root",
      negate(root(2, 3)),
      {},
      approximate("-1.2599210498948732", 15),
    ],
    [
      "a large inexact value, written in scientific notation",
      multiply(constants.e, power(10, 21)),
      {},
      {
        ...approximate("2718281828459045000000", 15),
        style: { notation: "scientific" },
      },
    ],
    [
      "a small inexact value, written in scientific notation",
      divide(constants.e, power(10, 7)),
      {},
      {
        ...approximate("0.00000027182818284590453", 15),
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
