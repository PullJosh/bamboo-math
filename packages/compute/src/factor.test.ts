import {
  add,
  call,
  constants,
  equals,
  eq,
  fraction,
  multiply,
  negate,
  power,
  rational,
  subtract,
  toDebugString,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  defineRule,
  describeStepText,
  factor,
  factorAc,
  factorByGrouping,
  factorDifferenceOfCubes,
  factorDifferenceOfSquares,
  factorGcf,
  factoringMethods,
  factorPerfectSquare,
  factorSumOfCubes,
  factorTrinomial,
  type AnyStep,
  type Computation,
} from "./index.js";
import { expectValidTrace } from "./testing.js";

const valid = <S extends AnyStep>(computation: Computation<S>, input: Node) => {
  expectValidTrace(computation, input);
  return computation;
};
const text = (node: Node) => toDebugString(node);
const x = (n: number) => (n === 1 ? "x" : power("x", n));
/** `c·xⁿ` for building polynomials quickly. */
const term = (c: number, n: number) =>
  n === 0 ? c : c === 1 ? x(n) : multiply.implicit(c, x(n));
const factored = (node: Node, options?: Parameters<typeof factor>[1]) =>
  text(valid(factor(node, options), node).result);

describe("greatest common factor", () => {
  test.each<[Node, string]>([
    [add(term(6, 3), term(9, 2)), "3x^2(2x + 3)"],
    [add(term(4, 1), 6), "2(2x + 3)"],
    [
      add(multiply.implicit(6, "x", "y"), multiply.implicit(9, "y")),
      "3y(2x + 3)",
    ],
    [add(negate(term(2, 2)), term(4, 1)), "-2x(x - 2)"],
    [subtract(negate("x"), 2), "-(x + 2)"],
    [
      add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3)),
      "1/6(3x + 2)",
    ],
    [
      add(multiply.implicit(3, call.bare(constants.sin, "x")), 6),
      "3(sin x + 2)",
    ],
  ])("%#: %s", (node, expected) => {
    expect(text(valid(factorGcf(node), node).result)).toBe(expected);
  });

  test("highlights the GCF and pairs each term with its quotient", () => {
    const node = add(term(6, 3), term(9, 2));
    const [step] = valid(factorGcf(node), node).steps;
    expect(step!.rule).toBe("factor.gcf");
    expect(step!.highlights).toEqual([
      {
        before: [],
        after: [
          ["args", 0],
          ["args", 1],
        ],
        role: "gcf",
      },
      { before: [["args", 0]], after: [["args", 2, "args", 0]] },
      { before: [["args", 1]], after: [["args", 2, "args", 1]] },
    ]);
    expect(describeStepText(step!)).toBe(
      "Factor out the greatest common factor, 3x^2",
    );
  });

  test("negative and rational GCFs can be turned off", () => {
    const negative = add(negate(term(2, 2)), term(4, 1));
    expect(
      text(valid(factorGcf(negative, { negativeGcf: false }), negative).result),
    ).toBe("2x(-x + 2)");
    const rationalCoefficients = add(
      multiply.implicit(fraction(1, 2), "x"),
      fraction(1, 3),
    );
    expect(
      valid(
        factorGcf(rationalCoefficients, { rationalGcf: false }),
        rationalCoefficients,
      ).steps,
    ).toEqual([]);
  });
});

describe("special patterns", () => {
  test.each<[Node, string]>([
    [subtract(x(2), 9), "(x - 3)(x + 3)"],
    [subtract(x(2), power("y", 2)), "(x - y)(x + y)"],
    [subtract(term(4, 2), 25), "(2x - 5)(2x + 5)"],
    [subtract(9, x(2)), "(3 - x)(3 + x)"],
  ])("difference of squares %#: %s", (node, expected) => {
    expect(text(valid(factorDifferenceOfSquares(node), node).result)).toBe(
      expected,
    );
  });

  test("difference of squares identifies a and b", () => {
    const node = subtract(x(2), 9);
    const [step] = valid(factorDifferenceOfSquares(node), node).steps;
    expect(step!.highlights).toEqual([
      {
        before: [["args", 0]],
        after: [
          ["args", 0, "args", 0],
          ["args", 1, "args", 0],
        ],
        role: "a",
      },
      {
        before: [["args", 1]],
        after: [
          ["args", 0, "args", 1],
          ["args", 1, "args", 1],
        ],
        role: "b",
      },
    ]);
    expect(
      step!.rule === "factor.differenceOfSquares" && text(step!.details.b),
    ).toBe("3");
  });

  test.each<[Node, string]>([
    [add(x(2), term(6, 1), 9), "(x + 3)^2"],
    [add(subtract(x(2), term(10, 1)), 25), "(x - 5)^2"],
    [
      add(
        term(4, 2),
        multiply.implicit(12, "x", "y"),
        multiply.implicit(9, power("y", 2)),
      ),
      "(2x + 3y)^2",
    ],
  ])("perfect square %#: %s", (node, expected) => {
    expect(text(valid(factorPerfectSquare(node), node).result)).toBe(expected);
  });

  test.each<[Node, string]>([
    [subtract(x(3), 8), "(x - 2)(x^2 + 2x + 4)"],
    [add(x(3), 27), "(x + 3)(x^2 - 3x + 9)"],
    [subtract(term(8, 3), power("y", 3)), "(2x - y)(4x^2 + 2xy + y^2)"],
  ])("cubes %#: %s", (node, expected) => {
    const computation: Computation<AnyStep> = text(node).includes("+")
      ? factorSumOfCubes(node)
      : factorDifferenceOfCubes(node);
    expect(text(valid(computation, node).result)).toBe(expected);
  });

  test("non-matching inputs don't match", () => {
    for (const node of [
      add(x(2), 9),
      subtract(x(2), 8),
      add(x(2), term(5, 1), 9),
    ]) {
      expect(factorDifferenceOfSquares(node).steps).toEqual([]);
      expect(factorPerfectSquare(node).steps).toEqual([]);
    }
    expect(factorSumOfCubes(add(x(3), 9)).steps).toEqual([]);
  });
});

describe("trinomials", () => {
  test.each<[Node, string]>([
    [add(x(2), term(5, 1), 6), "(x + 2)(x + 3)"],
    [subtract(subtract(x(2), "x"), 6), "(x - 3)(x + 2)"],
    [add(subtract(x(2), term(5, 1)), 6), "(x - 3)(x - 2)"],
    [
      add(
        x(2),
        multiply.implicit(5, "x", "y"),
        multiply.implicit(6, power("y", 2)),
      ),
      "(x + 2y)(x + 3y)",
    ],
    [add(x(4), term(5, 2), 6), "(x^2 + 2)(x^2 + 3)"],
  ])("x² + bx + c %#: %s", (node, expected) => {
    expect(text(valid(factorTrinomial(node), node).result)).toBe(expected);
  });

  test("the AC method shows its work as substeps", () => {
    const node = add(subtract(term(2, 2), term(7, 1)), 3);
    const computation = valid(factorAc(node), node);
    expect(text(computation.result)).toBe("(2x - 1)(x - 3)");
    const [step] = computation.steps;
    expect(step!.rule).toBe("factor.ac");
    expect(step!.substeps!.map((s) => s.rule)).toEqual([
      "factor.splitMiddle",
      "factor.groupPairs",
      "factor.commonBinomial",
    ]);
    expect(step!.substeps!.map((s) => text(s.after))).toEqual([
      "2x^2 - x - 6x + 3",
      "x(2x - 1) - 3(2x - 1)",
      "(2x - 1)(x - 3)",
    ]);
    expect(describeStepText(step!.substeps![0]!)).toContain(
      "ac = 6 and add to b = -7: -1 and -6",
    );
  });

  test.each<[Node, string]>([
    [add(term(6, 2), term(11, 1), 3), "(3x + 1)(2x + 3)"],
    [subtract(add(term(3, 2), term(5, 1)), 2), "(3x - 1)(x + 2)"],
  ])("AC %#: %s", (node, expected) => {
    expect(text(valid(factorAc(node), node).result)).toBe(expected);
  });

  test("trinomials that don't factor over the integers don't match", () => {
    for (const node of [add(x(2), "x", 1), add(term(2, 2), term(3, 1), 5)]) {
      expect(factorTrinomial(node).steps).toEqual([]);
      expect(factorAc(node).steps).toEqual([]);
    }
  });
});

describe("grouping", () => {
  test("groups four terms whose pairs share a binomial", () => {
    const node = add(x(3), term(2, 2), term(3, 1), 6);
    const computation = valid(factorByGrouping(node), node);
    expect(text(computation.result)).toBe("(x + 2)(x^2 + 3)");
    expect(computation.steps[0]!.substeps!.map((s) => text(s.after))).toEqual([
      "x^2(x + 2) + 3(x + 2)",
      "(x + 2)(x^2 + 3)",
    ]);
  });

  test("groupings that fail are not matched", () => {
    expect(
      factorByGrouping(add(x(3), term(2, 2), term(3, 1), 5)).steps,
    ).toEqual([]);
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
    [add(subtract(term(4, 3), term(14, 2)), term(6, 1)), "2x(2x - 1)(x - 3)"],
  ])("%#: %s", (node, expected) => {
    expect(factored(node)).toBe(expected);
  });

  test("nests each method as a substep", () => {
    const node = add(term(2, 2), term(10, 1), 12);
    const [step] = valid(factor(node), node).steps;
    expect(step!.rule).toBe("factor.completely");
    expect(step!.substeps!.map((s) => s.rule)).toEqual([
      "factor.gcf",
      "factor.trinomial",
    ]);
  });

  test("one method gives that method's step", () => {
    const node = subtract(x(2), 9);
    expect(valid(factor(node), node).steps.map((s) => s.rule)).toEqual([
      "factor.differenceOfSquares",
    ]);
  });

  test("something prime returns the same node and no steps", () => {
    for (const node of [add(x(2), 1), add("x", 1), multiply.implicit(3, "x")]) {
      const computation = valid(factor(node), node);
      expect(computation.result).toBe(node);
      expect(computation.steps).toEqual([]);
    }
  });

  test("works inside equations and with `at`", () => {
    const node = eq(subtract(x(2), 9), add(x(2), term(5, 1), 6));
    expect(factored(node)).toBe("(x - 3)(x + 3) = (x + 2)(x + 3)");
    const one = valid(factor(node, { at: ["operands", 1] }), node);
    expect(text(one.result)).toBe("x^2 - 9 = (x + 2)(x + 3)");
  });

  test("methods can be restricted, reordered, or extended", () => {
    const node = subtract(term(2, 2), 18);
    expect(factored(node, { methods: [factoringMethods[0]] })).toBe(
      "2(x^2 - 9)",
    );

    // A custom method: factor x² - 2 over the reals as (x - √2)(x + √2).
    const realSquares = defineRule({
      id: "custom.realDifferenceOfSquares",
      validity: "valid",
      match: (n) => (equals(n, subtract(x(2), 2)) ? {} : undefined),
      rewrite: () => ({
        result: multiply.implicit(
          {
            ...subtract("x", power(2, rational(1, 2))),
            style: { grouped: "round" },
          },
          {
            ...add("x", power(2, rational(1, 2))),
            style: { grouped: "round" },
          },
        ),
      }),
      describe: () => ["Factor over the reals"],
    });
    const custom = subtract(term(3, 2), 6);
    const computation = valid(
      factor(custom, { methods: [...factoringMethods, realSquares] }),
      custom,
    );
    expect(computation.steps[0]!.substeps!.map((s) => s.rule)).toEqual([
      "factor.gcf",
      "custom.realDifferenceOfSquares",
    ]);
  });
});
