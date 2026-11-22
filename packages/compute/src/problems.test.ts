import {
  add,
  call,
  constants,
  divide,
  eq,
  lambda,
  multiply,
  power,
  root,
  sqrt,
  subtract,
  symbol,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { evaluationProblems, type EvaluationProblem } from "./problems.js";
import type { Scope } from "./scope.js";

const x = symbol("x");
const f = symbol("f");
const a = symbol("a");
const b = symbol("b");
describe("evaluationProblems", () => {
  test.each<[string, Node, Scope, EvaluationProblem[]]>([
    ["every symbol given", add(x, 1), { x: 1 }, []],
    ["a parameter is bound", call(f, 1), { f: lambda([x], x) }, []],
    [
      "an unknown symbol, once",
      multiply(a, a, x),
      { x: 1 },
      [{ kind: "unknown", symbol: a }],
    ],
    [
      "an unknown symbol inside a definition",
      a,
      { a: add(b, 1) },
      [{ kind: "unknown", symbol: b }],
    ],
    ["an unknown function", call(f, 1), {}, [{ kind: "unknown", symbol: f }]],
    [
      "a circular definition",
      a,
      { a: add(b, 1), b: a },
      [{ kind: "circular", symbol: a }],
    ],
    [
      "a function called with the wrong arity",
      call(f, 1, 2),
      { f: lambda([x], x) },
      [{ kind: "arity", symbol: f, expected: 1, given: 2 }],
    ],
    ["i", constants.i, {}, [{ kind: "notANumber", node: constants.i }]],
    [
      "an equation",
      eq(x, 1),
      { x: 1 },
      [{ kind: "notANumber", node: eq(x, 1) }],
    ],
  ])("%s", (_, node, scope, expected) => {
    expect(evaluationProblems(node, scope)).toEqual(expected);
  });

  test("variables need no value", () => {
    expect(
      evaluationProblems(add(x, a), { a: 1 }, { variables: ["x"] }),
    ).toEqual([]);
  });

  test.each<[string, Node, Scope, EvaluationProblem[]]>([
    ["a rational value", divide(1, 3), {}, []],
    [
      "a cube root",
      add(1, root(2, 3)),
      {},
      [{ kind: "inexact", node: root(2, 3) }],
    ],
    ["e", constants.e, {}, [{ kind: "inexact", node: constants.e }]],
    ["a square root, which is exact", add(1, sqrt(2)), {}, []],
    [
      "division by zero",
      divide(1, subtract(x, 1)),
      { x: 1 },
      [{ kind: "noValue", node: divide(1, subtract(x, 1)) }],
    ],
    [
      "a power too large to work out",
      power(2, power(10, 9)),
      {},
      [{ kind: "tooLarge", node: power(2, power(10, 9)) }],
    ],
    [
      "other problems come first",
      add(a, sqrt(2)),
      {},
      [{ kind: "unknown", symbol: a }],
    ],
  ])("exact: %s", (_, node, scope, expected) => {
    expect(evaluationProblems(node, scope, { exact: true })).toEqual(expected);
  });

  test("exact can't be used with variables", () => {
    expect(() =>
      evaluationProblems(x, {}, { exact: true, variables: ["x"] }),
    ).toThrow(TypeError);
  });
});
