import { describe, expect, test } from "vitest";
import {
  add,
  apply,
  call,
  chain,
  constants,
  decimal,
  derivative,
  divide,
  emptySet,
  eq,
  finiteSet,
  fraction,
  functionDerivative,
  piecewise,
  grouped,
  integer,
  interval,
  matrix,
  mixed,
  multiply,
  negate,
  percent,
  power,
  rational,
  scientific,
  validate,
  withStyle,
  type Node,
} from "./index.js";

// Structs ADR 0003: builders never throw, and `validate` reports what's wrong
// with a node, each problem at its path.

/** The kind and path of each problem `validate` reports. */
const problems = (node: Node, context = {}) =>
  validate(node, context).map(({ kind, path }) => ({ kind, path }));

describe("builders are total", () => {
  test("a fraction over zero is the division it was written as", () => {
    expect(fraction(1, 0)).toEqual(divide(1, 0));
    expect(rational(3, 0)).toEqual(divide(3, 0));
  });

  test("a mixed number over zero is the sum it was written as", () => {
    expect(mixed(1, 2, 0)).toEqual(add(1, divide(2, 0)));
    expect(mixed(-1, 2, 0)).toEqual(negate(add(1, divide(2, 0))));
  });

  test("a ragged matrix is built as given", () => {
    expect(matrix([[1, 2], [3]]).rows).toEqual([
      [integer(1), integer(2)],
      [integer(3)],
    ]);
  });

  test("an unfinished chain keeps what it was given", () => {
    expect(chain(1, "lt")).toEqual({
      kind: "relation",
      operators: ["lt"],
      operands: [integer(1)],
    });
  });

  test("a derivative with no variable, or of order 0, is built", () => {
    expect(derivative("y").variables).toEqual([]);
    expect(functionDerivative("f", 0).order).toBe(0);
  });
});

describe("validate", () => {
  test("a well-formed tree has no problems", () => {
    const node = eq(
      add(power("x", 2), call.bare(constants.sin, "x")),
      matrix([
        [1, 2],
        [3, 4],
      ]),
    );
    expect(validate(node)).toEqual([]);
  });

  test("every problem has a message", () => {
    const [problem] = validate(apply("power", [1, 2, 3]));
    expect(problem?.message).toMatch(/power/);
  });

  test.each<[string, Node, ReturnType<typeof problems>]>([
    [
      "too many arguments",
      apply("power", [1, 2, 3]),
      [{ kind: "arity", path: [] }],
    ],
    ["too few arguments", apply("add", [1]), [{ kind: "arity", path: [] }]],
    [
      "an unknown operator",
      apply("frobnicate", ["x"]),
      [{ kind: "unknownOperator", path: [] }],
    ],
    [
      "a problem deep in the tree",
      add(1, negate(apply("root", ["x"]))),
      [{ kind: "arity", path: ["args", 1, "args", 0] }],
    ],
    // Sums flatten unless grouped (structs ADR 0001).
    [
      "a sum directly inside a sum",
      apply("add", ["a", apply("add", ["b", "c"])]),
      [{ kind: "nestedSum", path: ["args", 1] }],
    ],
    ["a grouped sum inside a sum", add("a", grouped(add("b", "c"))), []],
    ["a sum inside a product", multiply(2, add("b", "c")), []],
    // A rational is stored in lowest terms over a positive denominator.
    [
      "a rational not in lowest terms",
      { kind: "rational", numerator: "2", denominator: "4" },
      [{ kind: "unreducedRational", path: [] }],
    ],
    [
      "a rational over a negative denominator",
      { kind: "rational", numerator: "1", denominator: "-2" },
      [{ kind: "unreducedRational", path: [] }],
    ],
    [
      "a rational over zero",
      { kind: "rational", numerator: "1", denominator: "0" },
      [{ kind: "unreducedRational", path: [] }],
    ],
    [
      "a rational whose parts aren't integers",
      { kind: "rational", numerator: "1.5", denominator: "1" },
      [{ kind: "unreducedRational", path: [] }],
    ],
    [
      "onFunction on a power whose base isn't a call",
      withStyle(power("x", 2), { onFunction: true }),
      [{ kind: "misplacedStyle", path: [] }],
    ],
    [
      "emptySymbol on a set with elements",
      withStyle(finiteSet(1), { emptySymbol: true }),
      [{ kind: "misplacedStyle", path: [] }],
    ],
    [
      "too few decimal places",
      withStyle(decimal("0.25"), { notation: "decimal", places: 1 }),
      [{ kind: "tooFewPlaces", path: [] }],
    ],
    [
      "too few percent places",
      withStyle(percent("12.5"), { notation: "percent", places: 0 }),
      [{ kind: "tooFewPlaces", path: [] }],
    ],
    [
      "too few places on a scientific mantissa",
      withStyle(scientific("1.25", 3), {
        notation: "scientific",
        exponent: 3,
        places: 1,
      }),
      [{ kind: "tooFewPlaces", path: [] }],
    ],
    [
      "a decimal for a value that doesn't terminate",
      withStyle(rational(1, 3), { notation: "decimal" }),
      [{ kind: "nonTerminating", path: [] }],
    ],
    [
      "a percent for a value that doesn't terminate",
      withStyle(rational(1, 3), { notation: "percent" }),
      [{ kind: "nonTerminating", path: [] }],
    ],
    [
      "a ragged matrix",
      matrix([[1, 2], [3]]),
      [{ kind: "raggedMatrix", path: [] }],
    ],
    [
      "an interval with its ends crossed",
      interval("[", 5, 1, "]"),
      [{ kind: "crossedInterval", path: [] }],
    ],
    [
      "an interval from infinity",
      interval("(", constants.infinity, 1, "]"),
      [{ kind: "crossedInterval", path: [] }],
    ],
    [
      "an interval with crossed negative ends",
      interval("(", -1, -2, ")"),
      [{ kind: "crossedInterval", path: [] }],
    ],
    [
      "an interval to minus infinity",
      interval("(", 0, negate(constants.infinity), ")"),
      [{ kind: "crossedInterval", path: [] }],
    ],
    [
      "a chain with too few operands",
      chain(1, "lt"),
      [{ kind: "relationChain", path: [] }],
    ],
    [
      "a chain with no operator",
      chain(1),
      [{ kind: "relationChain", path: [] }],
    ],
    [
      "a derivative with no variable",
      derivative("y"),
      [{ kind: "derivativeVariables", path: [] }],
    ],
    [
      "a function's derivative of order 0",
      functionDerivative("f", 0),
      [{ kind: "derivativeOrder", path: [] }],
    ],
    [
      "a function's derivative of a fractional order",
      functionDerivative("f", 1.5),
      [{ kind: "derivativeOrder", path: [] }],
    ],
    [
      "a piecewise value with no cases",
      piecewise([], 0),
      [{ kind: "piecewiseCases", path: [] }],
    ],
    [
      "a negate wrapping a positive literal",
      add("x", apply("negate", [2])),
      [{ kind: "negatedLiteral", path: ["args", 1] }],
    ],
    [
      "afterPlus outside a sum",
      multiply(2, withStyle(negate("x"), { afterPlus: true })),
      [{ kind: "misplacedStyle", path: ["args", 1] }],
    ],
    [
      "afterPlus on the first term of a sum",
      add(withStyle(negate("x"), { afterPlus: true }), 1),
      [{ kind: "misplacedStyle", path: ["args", 0] }],
    ],
    [
      "a base on a function other than log",
      call(constants.sin, "x", 2),
      [{ kind: "arity", path: [] }],
    ],
    [
      "a logarithm with three arguments",
      call(constants.log, "x", 2, 3),
      [{ kind: "arity", path: [] }],
    ],
    [
      "a known function with no argument",
      call(constants.ln),
      [{ kind: "arity", path: [] }],
    ],
    [
      "afterPlus at the root",
      withStyle(negate("x"), { afterPlus: true }),
      [{ kind: "misplacedStyle", path: [] }],
    ],
  ])("reports %s", (_, node, expected) => {
    expect(problems(node)).toEqual(expected);
  });

  test.each<[string, Node]>([
    ["onFunction on a power of a call", power.onFunction(call("f", "x"), 2)],
    ["the empty set written ∅", emptySet()],
    ["a decimal with extra places", decimal("0.50")],
    [
      "a decimal that terminates",
      withStyle(fraction(1, 4), { notation: "decimal" }),
    ],
    ["an interval to infinity", interval("[", 0, constants.infinity, ")")],
    ["a point interval", interval("[", 1, 1, "]")],
    ["an interval with symbolic ends", interval("(", "b", "a", ")")],
    ["a chain of two relations", chain(1, "lt", "x", "le", 3)],
    ["a second derivative", functionDerivative("f", 2)],
    ["a negate wrapping a negative literal", negate(-2)],
    ["a + −b", add("a", withStyle(negate("b"), { afterPlus: true }))],
    ["a logarithm with a base", call.bare(constants.log, "x", 2)],
    ["a function of the context with any arguments", call("f", "x", "y")],
  ])("accepts %s", (_, node) => {
    expect(validate(node)).toEqual([]);
  });

  test("an operator the context adds is checked against its definition", () => {
    const context = {
      operators: {
        mod: {
          id: "mod",
          arity: { min: 2, max: 2 },
          commutative: false,
          associative: false,
        },
      },
    };
    expect(problems(apply("mod", [1, 2]), context)).toEqual([]);
    expect(problems(apply("mod", [1]), context)).toEqual([
      { kind: "arity", path: [] },
    ]);
  });
});
