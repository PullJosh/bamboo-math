import { describe, expect, test } from "vitest";
import {
  add,
  call,
  constants,
  derivative,
  eq,
  integer,
  integral,
  piecewise,
  product,
  summation,
  grouped,
  lambda,
  limit,
  lt,
  multiply,
  negate,
  power,
  setBuilder,
  subtract,
  symbol,
} from "./build.js";
import type { Node } from "./node.js";
import { substitute, substituteAll } from "./substitute.js";

const x = symbol("x");
const x1 = symbol("x", 1);
const k1 = symbol("k", 1);

describe("substitute", () => {
  test.each<[string, Node, string, Node, Node]>([
    [
      "every free occurrence",
      add(multiply(2, "x"), "x"),
      "x",
      symbol("t"),
      add(multiply(2, "t"), "t"),
    ],
    [
      "inside a subscript",
      symbol("x", "i"),
      "i",
      symbol("n"),
      symbol("x", "n"),
    ],
    [
      "not a lambda's parameter",
      add("x", lambda(["x"], add("x", "a"))),
      "x",
      symbol("t"),
      add("t", lambda(["x"], add("x", "a"))),
    ],
    [
      "a lambda's parameter renamed so it doesn't capture",
      lambda(["x"], add("x", "a")),
      "a",
      x,
      lambda([x1], add(x1, "x")),
    ],
    [
      "a set-builder's domain but not its variable",
      setBuilder(multiply("k", "a"), [["k", "a"]]),
      "a",
      symbol("b"),
      setBuilder(multiply("k", "b"), [["k", "b"]]),
    ],
    [
      "a set-builder's variable renamed so it doesn't capture",
      setBuilder(multiply("k", "a"), [["k", constants.integers]]),
      "a",
      symbol("k"),
      setBuilder(multiply(k1, "k"), [[k1, constants.integers]]),
    ],
    [
      "a limit's point but not its variable",
      limit(multiply("x", "a"), "x", "x"),
      "x",
      symbol("a"),
      limit(multiply("x", "a"), "x", "a"),
    ],
    [
      "a limit's variable renamed so it doesn't capture",
      limit(multiply("x", "a"), "x", 2),
      "a",
      x,
      limit(multiply(x1, "x"), x1, 2),
    ],
    [
      "not a function definition's parameter, on either side",
      eq(call("f", "x"), add("x", "a")),
      "x",
      symbol("t"),
      eq(call("f", "x"), add("x", "a")),
    ],
    [
      "a function definition's name and right side",
      eq(call("f", "x"), add("x", "a")),
      "f",
      symbol("g"),
      eq(call("g", "x"), add("x", "a")),
    ],
    [
      "a function definition's parameter renamed on both sides so it doesn't capture",
      eq(call("f", "x", "y"), add("x", "y", "a")),
      "a",
      x,
      eq(call("f", x1, "y"), add(x1, "y", "x")),
    ],
    [
      "into a derivative, when it doesn't involve its variable",
      derivative(multiply("a", "x"), "x"),
      "a",
      symbol("b"),
      derivative(multiply("b", "x"), "x"),
    ],
    [
      "a derivative of a body without its variable",
      derivative(5, "x"),
      "x",
      symbol("t"),
      derivative(5, "x"),
    ],
    [
      "a definite integral's bounds but not its variable",
      integral(multiply("x", "a"), "x", 0, "x"),
      "x",
      symbol("b"),
      integral(multiply("x", "a"), "x", 0, "b"),
    ],
    [
      "a definite integral's variable renamed so it doesn't capture",
      integral(multiply("x", "a"), "x", 0, 1),
      "a",
      x,
      integral(multiply(x1, "x"), x1, 0, 1),
    ],
    [
      "a sum's bounds but not its index",
      summation(multiply("x", "a"), "x", 0, "x"),
      "x",
      symbol("b"),
      summation(multiply("x", "a"), "x", 0, "b"),
    ],
    [
      "a sum's index renamed so it doesn't capture",
      summation(multiply("x", "a"), "x", 0, 1),
      "a",
      x,
      summation(multiply(x1, "x"), x1, 0, 1),
    ],
    [
      "a product's bounds, its index renamed so it doesn't capture",
      product(multiply("x", "a"), "x", "a", 1),
      "a",
      x,
      product(multiply(x1, "x"), x1, "x", 1),
    ],
    [
      "a piecewise value's values, conditions and otherwise",
      piecewise([["a", lt("a", "x")]], negate("a")),
      "a",
      x,
      piecewise([[x, lt(x, "x")]], negate(x)),
    ],
    [
      "into an indefinite integral, when it doesn't involve its variable",
      integral(multiply("a", "x"), "x"),
      "a",
      symbol("b"),
      integral(multiply("b", "x"), "x"),
    ],
    [
      "a number after a minus, which folds into it",
      subtract("x", "a"),
      "a",
      integer(2),
      add("x", integer(-2)),
    ],
    [
      "a negative number after a minus, which doesn't",
      subtract("x", "a"),
      "a",
      integer(-2),
      subtract("x", -2),
    ],
    [
      "a sum for a term, spread among the others",
      add("x", "a"),
      "a",
      add("b", 1),
      add("x", "b", 1),
    ],
    [
      "a grouped sum for a term, kept whole",
      add("x", "a"),
      "a",
      grouped(add("b", 1)),
      add("x", grouped(add("b", 1))),
    ],
    [
      "a number after a minus inside a binder",
      summation(subtract("k", "a"), "k", 0, 1),
      "a",
      integer(2),
      summation(subtract("k", 2), "k", 0, 1),
    ],
  ])("%s", (_, root, name, replacement, expected) => {
    expect(substitute(root, name, replacement)).toEqual(expected);
  });

  test("gives back the same node where nothing is replaced", () => {
    const f = lambda(["x"], power("x", 2));
    expect(substitute(f, "x", 3)).toBe(f);
  });

  test("replaces several symbols at once", () => {
    expect(
      substituteAll(add("x", "y"), [
        [symbol("x"), symbol("y")],
        [symbol("y"), symbol("x")],
      ]),
    ).toEqual(add("y", "x"));
  });

  test.each<[string, Node, string, Node]>([
    [
      "a derivative's variable",
      derivative(power("x", 2), "x"),
      "x",
      symbol("t"),
    ],
    [
      "something with a derivative's variable in it",
      derivative(multiply("a", "x"), "x"),
      "a",
      x,
    ],
  ])("refuses to replace %s before differentiating", (_, root, name, value) => {
    expect(() => substitute(root, name, value)).toThrow(/differentiate/);
  });

  test.each<[string, Node, string, Node]>([
    [
      "an indefinite integral's variable",
      integral(power("x", 2), "x"),
      "x",
      symbol("t"),
    ],
    [
      "something with an indefinite integral's variable in it",
      integral(multiply("a", "x"), "x"),
      "a",
      x,
    ],
  ])("refuses to replace %s before integrating", (_, root, name, value) => {
    expect(() => substitute(root, name, value)).toThrow(/integrate first/);
  });
});
