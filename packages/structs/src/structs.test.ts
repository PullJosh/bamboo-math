import { describe, expect, test } from "vitest";
import {
  abs,
  add,
  and,
  apply,
  approximate,
  bindingAt,
  call,
  chain,
  constants,
  decimal,
  derivative,
  defaultFunctions,
  functionsOf,
  spellSumTerm,
  isCondition,
  isLetterConstant,
  isKnownFunction,
  knownFunctions,
  divide,
  emptySet,
  eq,
  equals,
  children,
  finiteSet,
  fraction,
  freeSymbols,
  functionDerivative,
  grouped,
  ge,
  gt,
  identical,
  integer,
  interval,
  lambda,
  integral,
  product,
  piecewise,
  summation,
  limit,
  logBase,
  lt,
  mapNodes,
  matrix,
  mixed,
  multiply,
  negate,
  nodeAt,
  not,
  or,
  percent,
  plusMinus,
  power,
  rational,
  root,
  scientific,
  setBuilder,
  sign,
  sqrt,
  tuple,
  subtract,
  symbol,
  system,
  toDebugString,
  union,
  vector,
  visit,
  withStyle,
  type Context,
  type Call,
  type Node,
  type PathStep,
  type Rational,
} from "./index.js";
import { knownConstants } from "./known-constants.js";
import { builtinOperators } from "./operators.js";
import { isNegative } from "./rational.js";
import { binderOf } from "./traverse.js";

describe("known constants", () => {
  test("the table says which constants are functions", () => {
    expect(knownConstants.sin.category).toBe("function");
    expect(knownConstants.pi.category).toBe("number");
    expect(knownConstants.reals.category).toBe("set");
  });

  test("known functions are the constants that are functions", () => {
    expect(knownFunctions).toContain("arcsin");
    expect(knownFunctions).toContain("log");
    expect(knownFunctions).not.toContain("pi");
    expect(knownFunctions).not.toContain("reals");
    expect(knownFunctions).toHaveLength(18);
  });

  test.each([
    ["sin", true],
    ["coth", true],
    ["e", false],
    ["integers", false],
    ["lcm", false],
  ])("isKnownFunction(%s) is %s", (name, expected) => {
    expect(isKnownFunction(name)).toBe(expected);
  });

  test("every known constant has a node in constants", () => {
    for (const name of Object.keys(knownConstants)) {
      expect(constants[name as keyof typeof constants]).toEqual({
        kind: "constant",
        name,
      });
    }
  });
});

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
      style: { notation: "fraction", scale: "2" },
    });
    expect(decimal("-0.50")).toMatchObject({
      numerator: "-1",
      denominator: "2",
      style: { notation: "decimal", places: 2 },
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

  // Structs ADR 0002: style holds formatting choices, never the value again.
  test.each<[string, Node, object | undefined]>([
    ["an integer", integer(7), undefined],
    [
      "a decimal needing all its places",
      decimal("0.5"),
      { notation: "decimal" },
    ],
    ["0.50", decimal("0.50"), { notation: "decimal", places: 2 }],
    [".5", decimal(".5"), { notation: "decimal", leadingZero: false }],
    ["30.", decimal("30."), { notation: "decimal", trailingPoint: true }],
    ["½", fraction(1, 2), { notation: "fraction" }],
    ["2/4", fraction(2, 4), { notation: "fraction", scale: "2" }],
    ["0/5", fraction(0, 5), { notation: "fraction", scale: "5" }],
    [
      "(−2)/4",
      fraction(-2, 4),
      { notation: "fraction", scale: "2", sign: "numerator" },
    ],
    ["1 2/4", mixed(1, 2, 4), { notation: "mixed", scale: "2" }],
    ["12.5%", percent("12.5"), { notation: "percent" }],
    ["12.50%", percent("12.50"), { notation: "percent", places: 2 }],
    [
      "1.20 × 10³",
      scientific("1.20", 3),
      { notation: "scientific", exponent: 3, places: 2 },
    ],
    [
      "1.2 × 10⁻³",
      scientific("1.2", -3),
      { notation: "scientific", exponent: -3 },
    ],
  ])("style of %s holds formatting only", (_, node, style) => {
    expect(node.style).toEqual(style);
  });

  test("integer(0) is identical to a plain rational 0", () => {
    expect(identical(integer(0), rational(0))).toBe(true);
    expect(integer(0)).toEqual({
      kind: "rational",
      numerator: "0",
      denominator: "1",
    });
  });

  test("from plain numbers in constructors", () => {
    expect(add(0.25, 3).args).toEqual([rational(1, 4), rational(3)]);
    expect(add(1e-7).args).toEqual([rational(1, 10_000_000)]);
  });

  // Malformed literals are mistakes in the calling code, not math with no
  // rational meaning, so they still throw (see the experience log, #186).
  test("reject non-numbers", () => {
    expect(() => decimal("1.2.3")).toThrow();
    expect(() => rational(0.5)).toThrow();
    expect(() => integer(2 ** 60)).toThrow();
    expect(() => add(1, Infinity)).toThrow();
    expect(() => approximate(Infinity)).toThrow(RangeError);
  });

  test("reject a mantissa that isn't a string as a malformed literal", () => {
    // @ts-expect-error A mantissa is the digits as written.
    expect(() => scientific(1.5, 2)).toThrow(SyntaxError);
    // @ts-expect-error So are a decimal's.
    expect(() => decimal(0.5)).toThrow(SyntaxError);
  });
});

describe("isNegative", () => {
  test.each<[string, Rational, boolean]>([
    ["−3", integer(-3), true],
    ["3", integer(3), false],
    ["0", integer(0), false],
    ["(−1)/2", fraction(-1, 2) as Rational, true],
    ["−0.5", decimal("-0.5"), true],
  ])("%s is %s", (_, node, expected) => {
    expect(isNegative(node)).toBe(expected);
  });
});

test("approximate numbers count significant digits", () => {
  expect(approximate("0.00314").significantDigits).toBe(3);
  expect(approximate("3.140").significantDigits).toBe(4);
});

// JavaScript writes very small and very large numbers in exponent form.
test.each<[string, number | string, string, number]>([
  ["a tiny number", 1e-7, "0.0000001", 1],
  ["a huge number", 1e21, "1000000000000000000000", 1],
  ["a negative one", -1.5e-8, "-0.000000015", 2],
  ["exponent form as a string", "2.50e3", "2500", 3],
])("approximate takes %s", (_, value, digits, significant) => {
  const node = approximate(value);
  expect(node.value).toBe(digits);
  expect(node.significantDigits).toBe(significant);
  expect(toDebugString(approximate(value, 1))).not.toContain("e");
});

describe("equality", () => {
  test("equals ignores style; identical doesn't", () => {
    expect(equals(decimal("0.5"), fraction(1, 2))).toBe(true);
    expect(identical(decimal("0.5"), fraction(1, 2))).toBe(false);
    expect(identical(decimal("0.5"), decimal("0.5"))).toBe(true);
  });

  test("multiply's variants differ only in style", () => {
    expect(multiply.implicit(2, "x")).toEqual(
      withStyle(multiply(2, "x"), { sign: "implicit" }),
    );
    for (const written of [multiply.implicit, multiply.times, multiply.dot]) {
      expect(equals(written("u", "v"), multiply("u", "v"))).toBe(true);
      expect(identical(written("u", "v"), multiply("u", "v"))).toBe(false);
    }
  });

  test("divide's variants differ only in style", () => {
    for (const written of [divide.slash, divide.obelus]) {
      expect(equals(written("a", "b"), divide("a", "b"))).toBe(true);
      expect(identical(written("a", "b"), divide("a", "b"))).toBe(false);
    }
  });

  test("sin²x, (sin x)², and sin x vs sin(x) differ only in style", () => {
    const written = power.onFunction(call.bare(constants.sin, "x"), 2);
    const plain = power(call(constants.sin, "x"), 2);
    expect(equals(written, plain)).toBe(true);
    expect(identical(written, plain)).toBe(false);
    expect(call.bare(constants.sin, "x")).toEqual(
      withStyle(call(constants.sin, "x"), { parentheses: false }),
    );
  });

  test("a square root is a root of index 2, with the index unwritten", () => {
    expect(identical(sqrt("x"), root("x", 2))).toBe(true);
    expect(sqrt.showIndex("x")).toEqual(
      withStyle(root("x", 2), { showIndex: true }),
    );
    expect(equals(sqrt.showIndex("x"), sqrt("x"))).toBe(true);
    expect(identical(sqrt.showIndex("x"), sqrt("x"))).toBe(false);
  });

  test("tuples differing only in their brackets are equal", () => {
    const point = tuple(1, 2);
    expect(point).toEqual({
      kind: "tuple",
      elements: [integer(1), integer(2)],
    });
    expect(tuple.bare(1, 2)).toEqual(withStyle(point, { brackets: "none" }));
    expect(equals(tuple.bare(1, 2), point)).toBe(true);
    expect(identical(tuple.bare(1, 2), point)).toBe(false);
  });

  test("a vector's orientation is part of its meaning", () => {
    expect(vector([1, 2]).orientation).toBe("column");
    expect(equals(vector([1, 2], "row"), vector([1, 2], "column"))).toBe(false);
    expect(
      equals(vector([1, 2]), vector([1, 2], "column", { brackets: "round" })),
    ).toBe(true);
  });

  test("is structural, not mathematical", () => {
    expect(equals(add("x", 1), add(1, "x"))).toBe(false);
  });
});

// Structs ADR 0001: a spelling never changes a node's shape.
describe("canonical shapes", () => {
  test("subtraction is a sum with a negated term", () => {
    expect(subtract("a", "b")).toEqual(add("a", negate("b")));
    expect(equals(subtract("a", "b"), add("a", negate("b")))).toBe(true);
  });

  test("± is unary only: a ± b is a sum with a plusMinus term", () => {
    expect(plusMinus("a", "b")).toEqual(add("a", apply("plusMinus", ["b"])));
    expect(plusMinus(add("a", "b"), "c")).toEqual(
      add("a", "b", apply("plusMinus", ["c"])),
    );
    expect(plusMinus("b")).toEqual(apply("plusMinus", ["b"]));
  });

  test("a minus on a literal that isn't negative folds into the number", () => {
    expect(negate(2)).toEqual(integer(-2));
    expect(negate(fraction(1, 2))).toEqual(
      withStyle(rational(-1, 2), { notation: "fraction" }),
    );
    expect(negate(0)).toEqual(integer(0));
    expect(subtract(3, 2)).toEqual(add(3, -2));
  });

  test("a minus on a negative literal stays, so 3 − −2 keeps both signs", () => {
    expect(negate(-2)).toEqual(apply("negate", [-2]));
    expect(subtract(3, -2)).toEqual(add(3, apply("negate", [-2])));
  });

  test("sums flatten unless grouped", () => {
    expect(subtract(add("a", "b"), "c")).toEqual(add("a", "b", negate("c")));
    expect(add("a", add("b", "c"))).toEqual(add("a", "b", "c"));
    const nested = add("a", grouped(add("b", "c")));
    expect(nested.args).toHaveLength(2);
    expect(subtract(grouped(add("a", "b")), "c").args).toHaveLength(2);
  });

  test("a + −b is a − b with afterPlus on the negate", () => {
    const afterPlus = add("a", withStyle(negate("b"), { afterPlus: true }));
    expect(equals(afterPlus, subtract("a", "b"))).toBe(true);
    expect(identical(afterPlus, subtract("a", "b"))).toBe(false);
  });

  test("there is no subtract operator", () => {
    expect(builtinOperators).not.toHaveProperty("subtract");
  });
});

describe("traversal", () => {
  test("a piecewise value's children are its values, conditions and otherwise", () => {
    const node = piecewise([[1, gt("x", 0)]], "y");
    expect(children(node)).toEqual([
      [integer(1), ["cases", 0, "value"]],
      [gt("x", 0), ["cases", 0, "condition"]],
      [symbol("y"), ["otherwise"]],
    ]);
    expect(piecewise([[1, gt("x", 0)]])).not.toHaveProperty("otherwise");
    expect(equals(node, piecewise([[1, gt("x", 0)]]))).toBe(false);
    expect(
      equals(node, piecewise([[1, gt("x", 0)]], "y", { separator: "comma" })),
    ).toBe(true);
  });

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
    expect(toDebugString(mapped)).toBe("2y + 1 = 7");
    expect(toDebugString(tree)).toBe("2x + 1 = 7");
    const unchanged = mapNodes(tree, (node) => node);
    expect(unchanged).toBe(tree);
  });

  test("finds free symbols, respecting binders", () => {
    const f = lambda(["x"], add("x", "a"));
    expect(freeSymbols(f)).toEqual([symbol("a")]);
    const evens = setBuilder(multiply(2, "k"), [["k", constants.integers]]);
    expect(freeSymbols(evens)).toEqual([]);
    expect(freeSymbols(add(symbol("x", 1), symbol("x", 2)))).toHaveLength(2);
    // A limit binds its variable in its body, but not in its point.
    expect(freeSymbols(limit(multiply("x", "a"), "x", "x"))).toEqual([
      symbol("x"),
      symbol("a"),
    ]);
    expect(freeSymbols(limit(power("x", 2), "x", 2))).toEqual([]);
    // A derivative's value depends on its variable, so it stays free.
    expect(freeSymbols(derivative(power("x", 2), "x"))).toEqual([symbol("x")]);
    // A definite integral binds its variable in its body, but not in its
    // bounds; an indefinite one's value depends on it, so it stays free.
    expect(freeSymbols(integral(multiply("x", "a"), "x", 0, "x"))).toEqual([
      symbol("x"),
      symbol("a"),
    ]);
    expect(freeSymbols(integral(power("x", 2), "x", 0, 1))).toEqual([]);
    expect(freeSymbols(integral(power("x", 2), "x"))).toEqual([symbol("x")]);
    // A sum binds its index in its body, but not in its bounds.
    expect(freeSymbols(summation(multiply("n", "a"), "n", "n", "m"))).toEqual([
      symbol("n"),
      symbol("m"),
      symbol("a"),
    ]);
  });

  test("finds a function definition's parameters bound, on both sides", () => {
    expect(freeSymbols(eq(call("f", "x", "y"), add("x", "y", "z")))).toEqual([
      symbol("f"),
      symbol("z"),
    ]);
  });

  test("sees every binder as the symbols it binds and one body", () => {
    const f = lambda(["x", "y"], add("x", "y"));
    expect(binderOf(f)).toEqual({
      bound: [
        [symbol("x"), ["params", 0]],
        [symbol("y"), ["params", 1]],
      ],
      body: [[add("x", "y"), ["body"]]],
    });
    expect(binderOf(limit(power("x", 2), "x", "a"))).toEqual({
      bound: [[symbol("x"), ["variable"]]],
      body: [[power("x", 2), ["body"]]],
    });
    expect(binderOf(integral(power("x", 2), "x", 0, 1))).toEqual({
      bound: [[symbol("x"), ["variable"]]],
      body: [[power("x", 2), ["body"]]],
    });
    expect(binderOf(integral(power("x", 2), "x"))).toBeUndefined();
    expect(binderOf(summation(power("n", 2), "n", 1, 5))).toEqual({
      bound: [[symbol("n"), ["variable"]]],
      body: [[power("n", 2), ["body"]]],
    });
    expect(binderOf(product(power("n", 2), "n", 1, 5))).toEqual({
      bound: [[symbol("n"), ["variable"]]],
      body: [[power("n", 2), ["body"]]],
    });
    // A set-builder's element and conditions are one body; a binding's
    // domain is outside it.
    const evens = setBuilder(
      multiply(2, "k"),
      [["k", constants.integers]],
      [gt("k", 0)],
    );
    expect(binderOf(evens)).toEqual({
      bound: [[symbol("k"), ["bindings", 0, "variable"]]],
      body: [
        [multiply(2, "k"), ["element"]],
        [gt("k", 0), ["conditions", 0]],
      ],
    });
  });

  test("sees a function definition as binding its parameters in its right side", () => {
    const sumOfSquares = add(power("x", 2), power("y", 2));
    expect(binderOf(eq(call("f", "x", "y"), sumOfSquares))).toEqual({
      bound: [
        [symbol("x"), ["operands", 0, "args", 0]],
        [symbol("y"), ["operands", 0, "args", 1]],
      ],
      body: [[sumOfSquares, ["operands", 1]]],
    });
  });

  test("sees no binder in a relation whose left side isn't a call of a symbol on distinct symbols", () => {
    expect(binderOf(eq(call("f", "x", "x"), "x"))).toBeUndefined();
    expect(binderOf(eq(call("f", 2), 4))).toBeUndefined();
    expect(binderOf(eq("x", 3))).toBeUndefined();
    expect(binderOf(lt(call("f", "x"), 2))).toBeUndefined();
    expect(binderOf(chain(call("f", "x"), "eq", "x", "eq", 2))).toBeUndefined();
    expect(binderOf(eq(call(constants.sin, "x"), "y"))).toBeUndefined();
    expect(binderOf(eq(call("f"), 1))).toBeUndefined();
  });

  test("sees no binder in a derivative or an operator", () => {
    expect(binderOf(derivative(power("x", 2), "x"))).toBeUndefined();
    expect(binderOf(add("x", 1))).toBeUndefined();
  });

  test.each<[string, Node, PathStep[], ReturnType<typeof bindingAt>]>([
    [
      "a lambda's parameter where it's used",
      lambda(["x"], add("x", "a")),
      ["body", "args", 0],
      { binder: [], index: 0 },
    ],
    [
      "a lambda's parameter where it's bound",
      lambda(["x", "y"], add("x", "y")),
      ["params", 1],
      { binder: [], index: 1 },
    ],
    [
      "a free symbol",
      lambda(["x"], add("x", "a")),
      ["body", "args", 1],
      undefined,
    ],
    [
      "a node that isn't a symbol",
      lambda(["x"], add("x", "a")),
      ["body"],
      undefined,
    ],
    [
      "a symbol two lambdas bind, by the inner one",
      lambda(["x"], lambda(["x"], "x")),
      ["body", "body"],
      { binder: ["body"], index: 0 },
    ],
    [
      "a function definition's parameter on its right side",
      eq(call("f", "x", "y"), add("x", "y")),
      ["operands", 1, "args", 1],
      { binder: [], index: 1 },
    ],
    [
      "a function definition's name, which stays free",
      eq(call("f", "x"), "x"),
      ["operands", 0, "function"],
      undefined,
    ],
    [
      "a limit's variable in its point, which is outside it",
      limit(multiply("x", "a"), "x", "x"),
      ["point"],
      undefined,
    ],
    [
      "a symbol in a bound symbol's subscript, by a binder around it",
      lambda(["i"], lambda([symbol("x", "i")], symbol("x", "i"))),
      ["body", "params", 0, "subscript"],
      { binder: [], index: 0 },
    ],
  ])("finds the binder of %s", (_case, start, path, expected) => {
    expect(bindingAt(start, path)).toEqual(expected);
  });

  test("builds derivatives and limits", () => {
    expect(derivative("y", "x", "x").variables).toEqual([
      symbol("x"),
      symbol("x"),
    ]);
    expect(limit("x", "x", 0)).not.toHaveProperty("side");
    expect(integral("x", "x")).not.toHaveProperty("bounds");
    expect(integral("x", "x", 0, 1).bounds).toEqual({
      lower: integer(0),
      upper: integer(1),
    });
  });
});

describe("toDebugString", () => {
  const cases: [Node, string][] = [
    [subtract("a", grouped(subtract("b", "c"))), "a - (b - c)"],
    [subtract("a", "b"), "a - b"],
    [subtract("a", 2), "a - 2"],
    [subtract(3, -2), "3 - -2"],
    [add("a", withStyle(negate("b"), { afterPlus: true })), "a + -b"],
    [add(negate("a"), "b"), "-a + b"],
    [add(-2, "b"), "-2 + b"],
    [add("a", grouped(add("b", "c"))), "a + (b + c)"],
    [subtract("a", add("b", "c")), "a - (b + c)"],
    [add("a", negate(fraction(1, 2))), "a - 1/2"],
    [add("a", fraction(-1, 2)), "a + (-1)/2"],
    [
      multiply.implicit(
        2,
        grouped(
          multiply.implicit(
            3,
            grouped(multiply.implicit(4, grouped(add("x", 1))), "square"),
          ),
          "curly",
        ),
      ),
      "2{3[4(x + 1)]}",
    ],
    [subtract("a", subtract("b", "c")), "a - (b - c)"],
    [subtract(subtract("a", "b"), "c"), "a - b - c"],
    [power(power("a", "b"), "c"), "(a^b)^c"],
    [power("a", power("b", "c")), "a^b^c"],
    [multiply.implicit(2, add("x", 1)), "2(x + 1)"],
    [multiply.implicit(integer(2), negate("x")), "2(-x)"],
    // An unstyled product is written in textbook form (structs ADR 0002):
    // implicitly where that reads unambiguously, and with `·` otherwise.
    [multiply(2, "x"), "2x"],
    [multiply("x", "y"), "xy"],
    [multiply(2, constants.pi, "r"), "2πr"],
    [multiply(2, add("x", 1)), "2(x + 1)"],
    [multiply(-2, "x"), "-2x"],
    [multiply(2, 3), "2 · 3"],
    [multiply("x", 2), "x · 2"],
    [multiply(fraction(1, 2), "x"), "1/2 · x"],
    [multiply(power("x", 2), "y"), "x^2 · y"],
    [multiply(call.bare(constants.sin, "x"), "y"), "sin x · y"],
    [multiply("x", call(constants.sin, "y")), "x · sin(y)"],
    [multiply(2, call(constants.sin, "y")), "2sin(y)"],
    [multiply("x", -2), "x(-2)"],
    // An implicit product is written the same way: `x^2y` would misread.
    [multiply.implicit(power("x", 2), "y"), "x^2 · y"],
    [multiply.times(3, 4), "3 × 4"],
    [multiply.dot("a", "b", "c"), "a · b · c"],
    [divide(fraction(2, 4), decimal("0.50")), "2/4 / 0.50"],
    [divide.obelus(6, 3), "6 ÷ 3"],
    [divide(add("x", 1), 2), "(x + 1) / 2"],
    [sqrt(symbol("x", 1)), "root(x_1, 2)"],
    [call(constants.sin, multiply(2, constants.pi)), "sin(2π)"],
    [call(constants.arcsin, "x"), "arcsin(x)"],
    [call.bare(constants.sin, "x"), "sin x"],
    [call(constants.log, 100), "log(100)"],
    [call(constants.log, "x", 2), "log_2(x)"],
    [call.bare(constants.log, "x", 2), "log_2 x"],
    [
      call.bare(constants.log, multiply.implicit(2, "x"), add("b", 1)),
      "log_{b + 1} (2x)",
    ],
    [call(constants.log, "x", 10), "log_{10}(x)"],
    [power.onFunction(call.bare(constants.log, "x", 2), 2), "log_2^2 x"],
    [call.bare(constants.sin, multiply.implicit(2, "x")), "sin (2x)"],
    [power(call(constants.sin, "x"), 2), "sin(x)^2"],
    [power.onFunction(call(constants.sin, "x"), 2), "sin^2(x)"],
    [power.onFunction(call.bare(constants.sin, "x"), 2), "sin^2 x"],
    [
      power.onFunction(call.bare(constants.cos, "θ"), add("n", 1)),
      "cos^(n + 1) θ",
    ],
    [plusMinus(3), "±3"],
    [plusMinus(add("x", 1)), "±(x + 1)"],
    [eq("x", plusMinus(sqrt(2))), "x = ±root(2, 2)"],
    [plusMinus("x", 1), "x ± 1"],
    [call(constants.arccos, "x"), "arccos(x)"],
    [
      call(withStyle(constants.arctan, { notation: "inverse" }), 1),
      "tan^-1(1)",
    ],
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
    [
      withStyle(interval("(", 0, 1, ")"), { openEnd: "outwardSquare" }),
      "]0, 1[",
    ],
    [
      withStyle(interval("[", 0, 1, ")"), { openEnd: "outwardSquare" }),
      "[0, 1[",
    ],
    [vector([1, 2], "column"), "[1; 2]"],
    [vector([1, 2], "row"), "[1, 2]"],
    [vector([1, 2], "row", { brackets: "angle" }), "⟨1, 2⟩"],
    [matrix([[1]], { brackets: "round" }), "((1))"],
    [
      matrix([
        [1, 0],
        [0, 1],
      ]),
      "[[1, 0], [0, 1]]",
    ],
    [lambda(["x", "y"], add("x", "y")), "(x, y) ↦ x + y"],
    [setBuilder(multiply(2, "k"), [["k", constants.integers]]), "{2k | k ∈ ℤ}"],
    [
      withStyle(setBuilder("x", [], [eq("x", 1)]), { separator: "colon" }),
      "{x : x = 1}",
    ],
    [derivative(power("x", 2), "x"), "d/dx x^2"],
    [derivative(add("x", 1), "x"), "d/dx (x + 1)"],
    [withStyle(derivative("y", "x"), { notation: "fraction" }), "dy/dx"],
    [
      withStyle(derivative("y", "x", "x"), { notation: "fraction" }),
      "d^2y/dx^2",
    ],
    [
      withStyle(derivative("f", "x", "y"), {
        notation: "fraction",
        partial: true,
      }),
      "∂^2f/∂x ∂y",
    ],
    [withStyle(derivative("y", "x", "x"), { notation: "prime" }), "y′′"],
    [withStyle(derivative("y", "t"), { notation: "dot" }), "y\u0307"],
    [call(functionDerivative("f"), "x"), "f′(x)"],
    [
      withStyle(functionDerivative("f", 4), { notation: "parenthesizedOrder" }),
      "f^(4)",
    ],
    [limit(power("x", 2), "x", 2), "lim_{x → 2} x^2"],
    [limit(divide(1, "x"), "x", 0, "right"), "lim_{x → 0^+} (1 / x)"],
    [limit(divide(1, "x"), "x", constants.infinity), "lim_{x → ∞} (1 / x)"],
    [integral(power("x", 2), "x"), "∫ x^2 dx"],
    [integral(add("x", 1), "x", 0, constants.infinity), "∫_0^∞ (x + 1) dx"],
    [summation(power("n", 2), "n", 1, 5), "∑_{n = 1}^5 n^2"],
    [product(add("n", 1), "n", 1, 5), "∏_{n = 1}^5 (n + 1)"],
    [summation(add("n", 1), "n", 0, constants.infinity), "∑_{n = 0}^∞ (n + 1)"],
    [
      piecewise([
        [negate("x"), lt("x", 0)],
        ["x", ge("x", 0)],
      ]),
      "{ -x if x < 0; x if x ≥ 0 }",
    ],
    [piecewise([[1, gt("x", 0)]], 0), "{ 1 if x > 0; 0 otherwise }"],
    // Rationals, from their value and formatting choices.
    [integer(-3), "-3"],
    [rational(-1, 2), "-1/2"],
    [fraction(-1, 2), "(-1)/2"],
    [fraction(-2, 4), "(-2)/4"],
    [withStyle(rational(-1, 2), { notation: "fraction" }), "-1/2"],
    [decimal("-0.50"), "-0.50"],
    [decimal(".5"), ".5"],
    [decimal("30."), "30."],
    [mixed(-3, 2, 4), "-3 2/4"],
    [percent("12.50"), "12.50%"],
    [scientific("1.20", -3), "1.20 × 10^-3"],
    // Formatting choices carry onto a new value as they are.
    [withStyle(rational(3, 4), { notation: "decimal", places: 2 }), "0.75"],
    // A style that asks for the impossible falls back to the default.
    [withStyle(rational(1, 3), { notation: "decimal" }), "1/3"],
    [withStyle(rational(1, 2), { notation: "decimal", places: 0 }), "0.5"],
    // Approximate numbers, to their significant digits.
    [approximate("0.49999999999999994", 15), "0.5"],
    [approximate("3.140"), "3.140"],
    [approximate("123456.7", 3), "123000"],
    [approximate("-2.71828", 3), "-2.72"],
    [approximate("0.000123456", 2), "0.00012"],
    [approximate("9.996", 3), "10"],
    [
      withStyle(approximate("12345678900000000000000", 3), {
        notation: "scientific",
      }),
      "1.23 × 10^22",
    ],
    [
      withStyle(approximate("-0.0000012", 2), { notation: "scientific" }),
      "-1.2 × 10^-6",
    ],
  ];

  test.each(cases)("%#: %s", (node, expected) => {
    expect(toDebugString(node)).toBe(expected);
  });
});

describe("operators", () => {
  test("hold what an operator means, with spelling only for debugging", () => {
    expect(builtinOperators.divide).toEqual({
      id: "divide",
      arity: { min: 2, max: 2 },
      commutative: false,
      associative: false,
      debugSymbol: "/",
      debugNotation: "infix",
      debugPrecedence: 60,
    });
    for (const definition of Object.values(builtinOperators)) {
      expect(definition).not.toHaveProperty("precedence");
      expect(definition).not.toHaveProperty("symbol");
      expect(definition).not.toHaveProperty("notation");
    }
  });

  test("keep their old spellings for debugging", () => {
    const spellings = Object.fromEntries(
      Object.values(builtinOperators).map((d) => [
        d.id,
        [d.debugSymbol, d.debugNotation, d.debugPrecedence],
      ]),
    );
    expect(spellings).toEqual({
      or: ["∨", "infix", 10],
      and: ["∧", "infix", 20],
      not: ["¬", "prefix", 30],
      union: ["∪", "infix", 40],
      intersection: ["∩", "infix", 45],
      setDifference: ["∖", "infix", 40],
      add: ["+", "infix", 50],
      plusMinus: ["±", "prefix", 50],
      multiply: ["*", "infix", 60],
      divide: ["/", "infix", 60],
      negate: ["-", "prefix", 70],
      power: ["^", "infix", 80],
      factorial: ["!", "postfix", 90],
      root: ["root", "function", 100],
      abs: ["abs", "function", 100],
      sign: ["sign", "function", 100],
    });
  });

  test("include sign, the sign of a number", () => {
    expect(sign("x")).toEqual({
      kind: "apply",
      operator: "sign",
      args: [symbol("x")],
    });
    expect(toDebugString(multiply(sign("x"), power(abs("x"), "x")))).toBe(
      "sign(x) · abs(x)^x",
    );
  });

  test("combine relations with and, or and not", () => {
    const outside = or(lt("x", -1), gt("x", 1));
    expect(toDebugString(outside)).toBe("x < -1 ∨ x > 1");
    expect(toDebugString(withStyle(outside, { notation: "words" }))).toBe(
      "x < -1 or x > 1",
    );
    expect(toDebugString(and(gt("x", 0), not(eq("x", 2))))).toBe(
      "x > 0 ∧ ¬(x = 2)",
    );
    expect(
      toDebugString(withStyle(not(eq("x", 2)), { notation: "words" })),
    ).toBe("not (x = 2)");
  });

  test("tell a condition from a value", () => {
    expect(isCondition(lt("x", 1))).toBe(true);
    expect(isCondition(system(eq("x", 1), eq("y", 2)))).toBe(true);
    expect(isCondition(or(lt("x", -1), gt("x", 1)))).toBe(true);
    expect(isCondition(not(eq("x", 0)))).toBe(true);
    expect(isCondition(add("x", 1))).toBe(false);
    expect(isCondition(symbol("p"))).toBe(false);
  });

  const meaningOnly: Context = {
    operators: {
      mod: {
        id: "mod",
        arity: { min: 2, max: 2 },
        commutative: false,
        associative: false,
      },
      compose: {
        id: "compose",
        arity: { min: 2 },
        commutative: false,
        associative: true,
        debugSymbol: "∘",
        debugNotation: "infix",
      },
    },
  };

  test.each<[Node, string]>([
    [apply("mod", [7, 3]), "mod(7, 3)"],
    [add(apply("mod", ["a", 3]), 1), "mod(a, 3) + 1"],
    [apply("unknown", ["x"]), "unknown(x)"],
    [apply("compose", [add("f", "g"), "h"]), "(f + g) ∘ h"],
    [add(apply("compose", ["f", "g"]), 1), "(f ∘ g) + 1"],
  ])("without debug fields print as id(args): %#", (node, expected) => {
    expect(toDebugString(node, meaningOnly)).toBe(expected);
  });
});

describe("grouped", () => {
  const cases: [Node, string][] = [
    [grouped(symbol("x")), "(x)"],
    [grouped("x", "square"), "[x]"],
    [grouped(integer(-3)), "(-3)"],
    [multiply.implicit(2, grouped(integer(-3))), "2(-3)"],
    [grouped(fraction(1, 2), "curly"), "{1/2}"],
    [grouped(constants.pi), "(π)"],
    [grouped(withStyle(constants.arcsin, { notation: "inverse" })), "(sin^-1)"],
    [power(grouped(call.bare(constants.sin, "x")), 2), "(sin x)^2"],
    [grouped(power.onFunction(call.bare(constants.sin, "x"), 2)), "(sin^2 x)"],
    [tuple(1, 2), "(1, 2)"],
    [grouped(tuple(1, 2)), "((1, 2))"],
    [withStyle(tuple(1, 2), { brackets: "square" }), "[1, 2]"],
    [tuple.bare(1, 2), "1, 2"],
    [tuple.bare(tuple(1, 2), 3), "(1, 2), 3"],
    [tuple.bare(tuple.bare(1, 2), 3), "(1, 2), 3"],
    [call("f", tuple(1, 2)), "f((1, 2))"],
    [call("f", tuple.bare(1, 2)), "f((1, 2))"],
    [grouped(finiteSet(1, 2)), "({1, 2})"],
    [grouped(interval("(", 0, 1, "]"), "square"), "[(0, 1]]"],
    [grouped(eq("x", 1)), "(x = 1)"],
    [grouped(vector([1, 2], "row")), "([1, 2])"],
    [grouped(lambda(["x"], "x")), "(x ↦ x)"],
    [grouped(grouped("x")), "((x))"],
    [grouped(grouped("x", "square"), "curly"), "{[x]}"],
  ];

  test.each(cases)("%#: %s", (node, expected) => {
    expect(toDebugString(node)).toBe(expected);
  });

  test("keeps the value, so it differs only in style", () => {
    expect(equals(grouped("x"), symbol("x"))).toBe(true);
    expect(identical(grouped("x"), symbol("x"))).toBe(false);
    expect(grouped(symbol("x"))).toEqual(
      withStyle(symbol("x"), { grouped: ["round"] }),
    );
  });

  test("keeps a node's other style", () => {
    expect(grouped(decimal("0.50")).style).toEqual({
      notation: "decimal",
      places: 2,
      grouped: ["round"],
    });
  });

  test("adds brackets outside any it already has, outermost first", () => {
    expect(grouped(grouped("x"), "square").style).toEqual({
      grouped: ["square", "round"],
    });
  });
});

describe("a logarithm's base", () => {
  test.each<[Call, Node | undefined]>([
    [call(constants.log, "x", integer(2)), integer(2)],
    [call.bare(constants.log, "x", integer(2)), integer(2)],
    [call(constants.log, "x"), undefined],
    [call(constants.sin, "x"), undefined],
    [call(symbol("f"), "x", 2), undefined],
  ])("%#", (node, base) => {
    expect(logBase(node)).toEqual(base);
  });
});

describe("isLetterConstant", () => {
  const e = symbol("e");
  const i = symbol("i");
  test.each<[string, Context, boolean]>([
    ["e", {}, true],
    ["i", {}, true],
    ["x", {}, false],
    ["i", { constants: ["e", "i"] }, true],
    ["e", { constants: [] }, false],
    ["e", { variables: [{ symbol: e }] }, false],
    ["e", { functions: [{ name: "e", parenthesesRequired: true }] }, false],
    ["i", { constants: ["i"], variables: [{ symbol: i }] }, false],
    ["e", { variables: [{ symbol: symbol("e", integer(1)) }] }, true],
  ])("%s in %j is %s", (letter, context, expected) => {
    expect(isLetterConstant(letter, context)).toBe(expected);
  });
});

describe("spellSumTerm", () => {
  // How a sum's term after the first is joined to what's before it, and
  // what's written after the joiner (structs ADR 0001).
  test.each<[string, Node, ReturnType<typeof spellSumTerm>]>([
    ["a plain term", symbol("b"), { joiner: "plus", term: symbol("b") }],
    ["a negation", negate("b"), { joiner: "minus", term: symbol("b") }],
    [
      "a negation after a plus",
      withStyle(negate("b"), { afterPlus: true }),
      {
        joiner: "plus",
        term: withStyle(negate("b"), { afterPlus: true }),
      },
    ],
    ["a negative number", integer(-2), { joiner: "minus", term: integer(2) }],
    [
      "a negative decimal keeps its style",
      decimal("-0.50"),
      { joiner: "minus", term: decimal("0.50") },
    ],
    [
      "a fraction with its minus on the numerator",
      fraction(-1, 2),
      { joiner: "plus", term: fraction(-1, 2) },
    ],
    ["a ± term", plusMinus("b"), { joiner: "plusMinus", term: symbol("b") }],
    [
      "a grouped negation",
      grouped(negate("b")),
      { joiner: "plus", term: grouped(negate("b")) },
    ],
  ])("%s", (_, term, expected) => {
    expect(spellSumTerm(term)).toEqual(expected);
  });
});

describe("function declarations", () => {
  test("functionsOf a context is its functions, or the defaults", () => {
    const f = { name: "f", parenthesesRequired: true };
    expect(functionsOf({})).toBe(defaultFunctions);
    expect(functionsOf()).toBe(defaultFunctions);
    expect(functionsOf({ functions: [f] })).toEqual([f]);
  });

  test("by default, the known functions, called with or without parentheses", () => {
    expect(defaultFunctions).toContainEqual({
      name: "sin",
      parenthesesRequired: false,
    });
    expect(defaultFunctions.map(({ name }) => name)).toEqual(knownFunctions);
  });
});
