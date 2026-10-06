import { describe, expect, test } from "vitest";
import {
  add,
  approximate,
  call,
  chain,
  constants,
  decimal,
  divide,
  emptySet,
  eq,
  equals,
  finiteSet,
  fraction,
  freeSymbols,
  grouped,
  identical,
  integer,
  interval,
  lambda,
  mapNodes,
  matrix,
  mixed,
  multiply,
  negate,
  nodeAt,
  percent,
  power,
  rational,
  scientific,
  setBuilder,
  sqrt,
  subtract,
  symbol,
  toDebugString,
  union,
  vector,
  visit,
  withStyle,
  type Node,
  type PathStep,
} from "./index.js";

describe("rationals", () => {
  test("store their value in lowest terms with a positive denominator", () => {
    expect(rational(2, -4)).toEqual({
      kind: "rational",
      numerator: "-1",
      denominator: "2",
    });
  });

  test("keep integers of any size", () => {
    const big = "123456789012345678901234567890";
    expect(rational(big).numerator).toBe(big);
    expect(JSON.parse(JSON.stringify(rational(big)))).toEqual(rational(big));
  });

  test("remember how they were written", () => {
    expect(fraction(2, 4)).toMatchObject({
      numerator: "1",
      denominator: "2",
      style: { notation: "fraction", numerator: "2", denominator: "4" },
    });
    expect(decimal("-0.50")).toMatchObject({
      numerator: "-1",
      denominator: "2",
      style: { notation: "decimal", digits: "-0.50" },
    });
    expect(percent("12.5")).toMatchObject({ numerator: "1", denominator: "8" });
    expect(mixed(-1, 1, 2)).toMatchObject({
      numerator: "-3",
      denominator: "2",
    });
    expect(scientific("1.2", -3)).toMatchObject({
      numerator: "3",
      denominator: "2500",
    });
  });

  test("from plain numbers in constructors", () => {
    expect(add(0.25, 3).args).toEqual([rational(1, 4), rational(3)]);
  });

  test("reject non-numbers", () => {
    expect(() => decimal("1.2.3")).toThrow();
    expect(() => rational(1, 0)).toThrow();
    expect(() => rational(0.5)).toThrow();
  });
});

test("approximate numbers count significant digits", () => {
  expect(approximate("0.00314").significantDigits).toBe(3);
  expect(approximate("3.140").significantDigits).toBe(4);
});

describe("equality", () => {
  test("equals ignores style; identical doesn't", () => {
    expect(equals(decimal("0.5"), fraction(1, 2))).toBe(true);
    expect(identical(decimal("0.5"), fraction(1, 2))).toBe(false);
    expect(identical(decimal("0.5"), decimal("0.5"))).toBe(true);
  });

  test("is structural, not mathematical", () => {
    expect(equals(add("x", 1), add(1, "x"))).toBe(false);
  });
});

describe("traversal", () => {
  const tree = eq(add(multiply(2, "x"), 1), 7);

  test("visits every node with its path", () => {
    const paths: PathStep[][] = [];
    visit(tree, (_, path) => void paths.push(path));
    expect(paths).toContainEqual(["operands", 0, "args", 0, "args", 1]);
    expect(nodeAt(tree, ["operands", 0, "args", 0, "args", 1])).toEqual(
      symbol("x"),
    );
    expect(nodeAt(tree, ["operands", 5])).toBeUndefined();
  });

  test("maps bottom-up without touching unchanged nodes", () => {
    const mapped = mapNodes(tree, (node) =>
      node.kind === "symbol" ? symbol("y") : node,
    );
    expect(toDebugString(mapped)).toBe("2 * y + 1 = 7");
    expect(toDebugString(tree)).toBe("2 * x + 1 = 7");
    const unchanged = mapNodes(tree, (node) => node);
    expect(unchanged).toBe(tree);
  });

  test("finds free symbols, respecting binders", () => {
    const f = lambda(["x"], add("x", "a"));
    expect(freeSymbols(f)).toEqual([symbol("a")]);
    const evens = setBuilder(multiply(2, "k"), [["k", constants.integers]]);
    expect(freeSymbols(evens)).toEqual([]);
    expect(freeSymbols(add(symbol("x", 1), symbol("x", 2)))).toHaveLength(2);
  });
});

describe("toDebugString", () => {
  const cases: [Node, string][] = [
    [subtract("a", grouped(subtract("b", "c"))), "a - (b - c)"],
    [subtract("a", subtract("b", "c")), "a - (b - c)"],
    [subtract(subtract("a", "b"), "c"), "a - b - c"],
    [power(power("a", "b"), "c"), "(a^b)^c"],
    [power("a", power("b", "c")), "a^b^c"],
    [
      withStyle(multiply(2, add("x", 1)), { multiplication: "implicit" }),
      "2(x + 1)",
    ],
    [
      withStyle(multiply(integer(2), negate("x")), {
        multiplication: "implicit",
      }),
      "2(-x)",
    ],
    [divide(fraction(2, 4), decimal("0.50")), "2/4 / 0.50"],
    [sqrt(symbol("x", 1)), "root(x_1, 2)"],
    [call(constants.sin, multiply(2, constants.pi)), "sin(2 * π)"],
    [chain(1, "lt", "x", "le", 3), "1 < x ≤ 3"],
    [
      union(
        interval("(", negate(constants.infinity), 0, ")"),
        interval("[", 1, 2, "]"),
      ),
      "(-∞, 0) ∪ [1, 2]",
    ],
    [finiteSet(), "{}"],
    [emptySet(), "∅"],
    [vector([1, 2], { orientation: "column" }), "[1; 2]"],
    [
      matrix([
        [1, 0],
        [0, 1],
      ]),
      "[[1, 0], [0, 1]]",
    ],
    [lambda(["x", "y"], add("x", "y")), "(x, y) ↦ x + y"],
    [
      setBuilder(multiply(2, "k"), [["k", constants.integers]]),
      "{2 * k | k ∈ ℤ}",
    ],
  ];

  test.each(cases)("%#: %s", (node, expected) => {
    expect(toDebugString(node)).toBe(expected);
  });
});
