import {
  add,
  call,
  constants,
  equals,
  eq,
  fraction,
  grouped,
  multiply,
  negate,
  power,
  sqrt,
  subtract,
  toDebugString,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  factor,
  factorByGrouping,
  factorDifferenceOfCubes,
  factorDifferenceOfSquares,
  factorGcf,
  factoringMethods,
  factorPerfectSquare,
  factorSumOfCubes,
  factorTrinomial,
  type FactoringMethod,
  type FactoringSettings,
} from "./index.js";
import { expectSameValue } from "./testing.js";

const x = (n: number) => (n === 1 ? "x" : power("x", n));
/** `c·xⁿ` for building polynomials quickly. */
const term = (c: number, n: number) =>
  n === 0 ? c : c === 1 ? x(n) : multiply.implicit(c, x(n));

/** What a method gives, as text, after checking it has the input's value. */
function by(
  method: FactoringMethod,
  node: Node,
  settings: FactoringSettings = {},
): string | undefined {
  const result = method(node, settings);
  if (result) expectSameValue(node, result);
  return result && toDebugString(result);
}

function factored(node: Node, options?: Parameters<typeof factor>[1]): string {
  const result = factor(node, options);
  expectSameValue(node, result);
  return toDebugString(result);
}

describe("greatest common factor", () => {
  test.each<[Node, string]>([
    [add(term(6, 3), term(9, 2)), "3x^2 · (2x + 3)"],
    [add(term(4, 1), 6), "2(2x + 3)"],
    [
      add(multiply.implicit(6, "x", "y"), multiply.implicit(9, "y")),
      "3y(2x + 3)",
    ],
    [add(negate(term(2, 2)), term(4, 1)), "-2x(x - 2)"],
    [subtract(negate("x"), 2), "-(x + 2)"],
    [subtract(negate(x(2)), "x"), "-(x(x + 1))"],
    [
      add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3)),
      "1/6 · (3x + 2)",
    ],
    [
      add(multiply.implicit(3, call.bare(constants.sin, "x")), 6),
      "3(sin x + 2)",
    ],
  ])("%#: %s", (node, expected) => {
    expect(by(factorGcf, node)).toBe(expected);
  });

  test("negative and rational GCFs can be turned off", () => {
    expect(
      by(factorGcf, add(negate(term(2, 2)), term(4, 1)), {
        negativeGcf: false,
      }),
    ).toBe("2x(-x + 2)");
    expect(
      by(
        factorGcf,
        add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3)),
        { rationalGcf: false },
      ),
    ).toBeUndefined();
  });
});

describe("special patterns", () => {
  test.each<[FactoringMethod, Node, string]>([
    [factorDifferenceOfSquares, subtract(x(2), 9), "(x - 3)(x + 3)"],
    [
      factorDifferenceOfSquares,
      subtract(x(2), power("y", 2)),
      "(x - y)(x + y)",
    ],
    [factorDifferenceOfSquares, subtract(term(4, 2), 25), "(2x - 5)(2x + 5)"],
    [factorDifferenceOfSquares, subtract(9, x(2)), "(3 - x)(3 + x)"],
    [factorPerfectSquare, add(x(2), term(6, 1), 9), "(x + 3)^2"],
    [factorPerfectSquare, add(subtract(x(2), term(10, 1)), 25), "(x - 5)^2"],
    [
      factorPerfectSquare,
      add(
        term(4, 2),
        multiply.implicit(12, "x", "y"),
        multiply.implicit(9, power("y", 2)),
      ),
      "(2x + 3y)^2",
    ],
    [factorDifferenceOfCubes, subtract(x(3), 8), "(x - 2)(x^2 + 2x + 4)"],
    [factorSumOfCubes, add(x(3), 27), "(x + 3)(x^2 - 3x + 9)"],
    [
      factorDifferenceOfCubes,
      subtract(term(8, 3), power("y", 3)),
      "(2x - y)(4x^2 + 2xy + y^2)",
    ],
  ])("%#: %s", (method, node, expected) => {
    expect(by(method, node)).toBe(expected);
  });

  test.each<[FactoringMethod, Node]>([
    [factorDifferenceOfSquares, add(x(2), 9)],
    [factorDifferenceOfSquares, subtract(x(2), 8)],
    [factorPerfectSquare, add(x(2), term(5, 1), 9)],
    [factorSumOfCubes, add(x(3), 9)],
    [factorDifferenceOfSquares, power("x", 2)],
  ])("%#: doesn't apply to %s", (method, node) => {
    expect(by(method, node)).toBeUndefined();
  });
});

describe("trinomials", () => {
  test.each<[FactoringMethod, Node, string]>([
    [factorTrinomial, add(x(2), term(5, 1), 6), "(x + 2)(x + 3)"],
    [factorTrinomial, subtract(subtract(x(2), "x"), 6), "(x - 3)(x + 2)"],
    [factorTrinomial, add(subtract(x(2), term(5, 1)), 6), "(x - 3)(x - 2)"],
    [
      factorTrinomial,
      add(
        x(2),
        multiply.implicit(5, "x", "y"),
        multiply.implicit(6, power("y", 2)),
      ),
      "(x + 2y)(x + 3y)",
    ],
    [factorTrinomial, add(x(4), term(5, 2), 6), "(x^2 + 2)(x^2 + 3)"],
    [
      factorTrinomial,
      add(subtract(term(2, 2), term(7, 1)), 3),
      "(x - 3)(2x - 1)",
    ],
    [factorTrinomial, add(term(6, 2), term(11, 1), 3), "(3x + 1)(2x + 3)"],
    [
      factorTrinomial,
      subtract(add(term(3, 2), term(5, 1)), 2),
      "(3x - 1)(x + 2)",
    ],
  ])("%#: %s", (method, node, expected) => {
    expect(by(method, node)).toBe(expected);
  });

  test.each<[FactoringMethod, Node]>([
    [factorTrinomial, add(x(2), "x", 1)],
    [factorTrinomial, add(term(2, 2), term(3, 1), 5)],
  ])("%#: doesn't factor %s over the integers", (method, node) => {
    expect(by(method, node)).toBeUndefined();
  });
});

describe("grouping", () => {
  test.each<[Node, string | undefined]>([
    [add(x(3), term(2, 2), term(3, 1), 6), "(x + 2)(x^2 + 3)"],
    [add(x(3), x(2), "x", 1), "(x + 1)(x^2 + 1)"],
    [
      subtract(subtract(add(x(3), term(2, 2)), term(9, 1)), 18),
      "(x + 2)(x^2 - 9)",
    ],
    [add(x(3), term(2, 2), term(3, 1), 5), undefined],
  ])("%#: %s", (node, expected) => {
    expect(by(factorByGrouping, node)).toBe(expected);
  });
});

describe("factor completely", () => {
  test.each<[Node, string]>([
    [subtract(term(2, 2), 18), "2(x - 3)(x + 3)"],
    [add(term(2, 2), term(10, 1), 12), "2(x + 2)(x + 3)"],
    [
      subtract(subtract(add(x(3), term(2, 2)), term(9, 1)), 18),
      "(x + 2)(x - 3)(x + 3)",
    ],
    [subtract(x(4), 1), "(x - 1)(x + 1)(x^2 + 1)"],
    [add(subtract(term(4, 3), term(14, 2)), term(6, 1)), "2x(x - 3)(2x - 1)"],
    [add(subtract(x(4), term(2, 2)), 1), "(x - 1)^2 · (x + 1)^2"],
    [subtract(negate(term(2, 2)), 2), "-2(x^2 + 1)"],
    [add(negate(term(2, 2)), 18), "-2(x - 3)(x + 3)"],
    [subtract(x(2), 9), "(x - 3)(x + 3)"],
  ])("%#: %s", (node, expected) => {
    expect(factored(node)).toBe(expected);
  });

  test("something prime returns the same node", () => {
    for (const node of [add(x(2), 1), add("x", 1), multiply.implicit(3, "x")]) {
      expect(factor(node)).toBe(node);
    }
  });

  test("works inside equations and with `at`", () => {
    const node = eq(subtract(x(2), 9), add(x(2), term(5, 1), 6));
    expect(factored(node)).toBe("(x - 3)(x + 3) = (x + 2)(x + 3)");
    expect(toDebugString(factor(node, { at: ["operands", 1] }))).toBe(
      "x^2 - 9 = (x + 2)(x + 3)",
    );
  });

  test("passes its settings to the methods", () => {
    expect(
      factored(add(negate(term(2, 2)), term(4, 1)), { negativeGcf: false }),
    ).toBe("2x(-x + 2)");
  });

  test("methods can be restricted, reordered, or extended", () => {
    expect(factored(subtract(term(2, 2), 18), { methods: [factorGcf] })).toBe(
      "2(x^2 - 9)",
    );

    // A custom method: factor x² - 2 over the reals as (x - √2)(x + √2).
    const realSquares: FactoringMethod = (n) =>
      equals(n, subtract(x(2), 2))
        ? multiply.implicit(
            grouped(subtract("x", sqrt(2))),
            grouped(add("x", sqrt(2))),
          )
        : undefined;
    expect(
      factored(subtract(term(3, 2), 6), {
        methods: [...factoringMethods, realSquares],
      }),
    ).toBe("3(x - root(2, 2))(x + root(2, 2))");
  });
});
