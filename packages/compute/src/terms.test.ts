import {
  add,
  call,
  constants,
  eq,
  fraction,
  grouped,
  multiply,
  nodeAt,
  power,
  sqrt,
  subtract,
  toDebugString,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  collect,
  combineLikeTerms,
  describeStepText,
  expand,
  type Computation,
  type Step,
} from "./index.js";
import { expectValidTrace } from "./testing.js";

const valid = (computation: Computation<Step>, input: Node) => {
  expectValidTrace(computation, input);
  return computation;
};
const text = (node: Node) => toDebugString(node);
const sinX = call.bare(constants.sin, "x");
const x2 = power("x", 2);

describe("combineLikeTerms", () => {
  const combine = (node: Node) => valid(combineLikeTerms(node), node);

  test.each<[Node, string]>([
    [add(multiply.implicit(3, "x"), 5, multiply.implicit(2, "x")), "5x + 5"],
    [
      add(
        multiply.implicit(fraction(1, 2), "x"),
        multiply.implicit(fraction(1, 3), "x"),
      ),
      "5/6x",
    ],
    [add(multiply.implicit(3, sinX), multiply.implicit(2, sinX)), "5sin x"],
    [add(multiply.implicit(2, sqrt(2)), sqrt(2)), "3root(2, 2)"],
    [
      add(multiply.implicit("x", "y"), multiply.implicit(2, "y", "x"), "x"),
      "3xy + x",
    ],
    [subtract(add("x", x2), multiply.implicit(2, "x")), "x^2 - x"],
    [add(5, "x", x2, multiply.implicit(2, "x")), "x^2 + 3x + 5"],
  ])("%#: %s", (node, expected) => {
    expect(text(combine(node).result)).toBe(expected);
  });

  test("pairs each group of like terms with the term it became", () => {
    const node = add(multiply.implicit(3, "x"), 5, multiply.implicit(2, "x"));
    const { steps } = combine(node);
    expect(steps).toHaveLength(1);
    expect(steps[0]!.rule).toBe("combine.likeTerms");
    expect(steps[0]!.highlights).toEqual([
      {
        before: [
          ["args", 0],
          ["args", 2],
        ],
        after: [["args", 0]],
        role: "likeTerms",
      },
    ]);
    expect(describeStepText(steps[0]!)).toBe(
      "Combine like terms: 3x + 2x = 5x",
    );
  });

  test("removes terms that cancel, with the cleanup as its own steps", () => {
    const node = subtract(
      add(multiply.implicit(3, "x"), 5),
      multiply.implicit(3, "x"),
    );
    const computation = combine(node);
    expect(text(computation.result)).toBe("5");
    expect(computation.steps.map((s) => s.rule)).toEqual([
      "combine.likeTerms",
      "arithmetic.multiplyByZero",
      "arithmetic.addZero",
    ]);
  });

  test("keeps untouched terms and the sum's brackets", () => {
    const untouched = multiply.dot(7, "y");
    const node = grouped(add("x", untouched, "x"), "square");
    const { result } = combine(node);
    expect(text(result)).toBe("[2x + 7 · y]");
    expect(nodeAt(result, ["args", 1])).toBe(untouched);
  });

  test("works inside equations and with `at`", () => {
    const node = eq(add("x", "x"), add("y", "y"));
    expect(text(combine(node).result)).toBe("2x = 2y");
    const one = valid(combineLikeTerms(node, { at: ["operands", 1] }), node);
    expect(text(one.result)).toBe("x + x = 2y");
  });

  test("combines a whole sum once, not each piece", () => {
    const node = add(subtract(add("x", 1), "x"), "x");
    expect(
      combine(node).steps.filter((s) => s.rule === "combine.likeTerms"),
    ).toHaveLength(1);
  });

  test("nothing to do gives the same node and no steps", () => {
    const node = add("x", "y", 1);
    const computation = combine(node);
    expect(computation.result).toBe(node);
    expect(computation.steps).toEqual([]);
  });
});

describe("expand", () => {
  const xPlus = (n: number) => grouped(add("x", n));
  const xMinus = (n: number) => grouped(subtract("x", n));

  test("expands a product of sums and combines like terms", () => {
    const node = multiply.implicit(xPlus(2), xMinus(3));
    const computation = valid(expand(node), node);
    expect(text(computation.result)).toBe("x^2 - x - 6");
    expect(computation.steps.map((s) => s.rule)).toEqual([
      "expand.distribute",
      "combine.likeTerms",
    ]);
  });

  test("distributing nests multiplying out and each partial product", () => {
    const node = multiply.implicit(xPlus(2), xMinus(3));
    const [distribute] = valid(expand(node), node).steps;
    expect(distribute!.substeps!.map((s) => s.rule)).toEqual([
      "expand.partialProducts",
      "monomial.multiply",
      "monomial.multiply",
      "monomial.multiply",
      "arithmetic.multiply",
    ]);
    expect(text(distribute!.substeps![0]!.after)).toBe(
      "x · x - x · 3 + 2 · x - 2 · 3",
    );
    // The first partial product came from the first term of each factor.
    expect(distribute!.highlights[0]).toEqual({
      before: [
        ["args", 0, "args", 0],
        ["args", 1, "args", 0],
      ],
      after: [["args", 0, "args", 0, "args", 0]],
    });
  });

  test("`combine: false` leaves the distributed form", () => {
    const node = multiply.implicit(xPlus(2), xMinus(3));
    const computation = valid(expand(node, { combine: false }), node);
    expect(text(computation.result)).toBe("x^2 - 3x + 2x - 6");
  });

  test.each<[Node, string]>([
    [power(xPlus(1), 3), "x^3 + 3x^2 + 3x + 1"],
    [multiply.implicit(3, xPlus(2)), "3x + 6"],
    [multiply.implicit(-2, xMinus(1)), "-2x + 2"],
    [multiply.implicit(xMinus(3), xPlus(3)), "x^2 - 9"],
    [
      multiply.implicit(grouped(add("x", "y")), grouped(subtract("x", "y"))),
      "x^2 - y^2",
    ],
    [
      multiply.implicit(
        2,
        grouped(add("x", multiply.implicit(xPlus(1), xPlus(2)))),
      ),
      "2x^2 + 8x + 4",
    ],
    [subtract("x", grouped(add(multiply.implicit(2, "x"), 1))), "-x - 1"],
    [multiply.implicit(sinX, xPlus(1)), "xsin x + sin x"],
  ])("%#: %s", (node, expected) => {
    expect(text(valid(expand(node), node).result)).toBe(expected);
  });

  test("expands both sides of an equation", () => {
    const node = eq(
      multiply.implicit(xPlus(1), xPlus(1)),
      multiply.implicit(2, xPlus(3)),
    );
    expect(text(valid(expand(node), node).result)).toBe(
      "x^2 + 2x + 1 = 2x + 6",
    );
  });

  test("expands only inside `at`", () => {
    const node = eq(
      multiply.implicit(xPlus(1), xPlus(1)),
      multiply.implicit(2, xPlus(3)),
    );
    const computation = valid(expand(node, { at: ["operands", 1] }), node);
    expect(text(computation.result)).toBe("(x + 1)(x + 1) = 2x + 6");
  });
});

describe("collect", () => {
  test("collects terms by a variable", () => {
    const node = add(
      multiply.implicit("a", "x"),
      multiply.implicit("b", "x"),
      "c",
    );
    const computation = valid(collect(node, "x"), node);
    expect(text(computation.result)).toBe("(a + b)x + c");
    expect(computation.steps[0]!.highlights).toEqual([
      {
        before: [
          ["args", 0],
          ["args", 1],
        ],
        after: [["args", 0]],
        role: "collected",
      },
    ]);
    expect(describeStepText(computation.steps[0]!)).toBe(
      "Collect by x: ax + bx = (a + b)x",
    );
  });

  test("groups by each power, highest first", () => {
    const node = add(
      multiply.implicit("a", x2),
      multiply.implicit("b", "x"),
      multiply.implicit("c", x2),
      "d",
      multiply.implicit(2, "x"),
    );
    expect(text(valid(collect(node, "x"), node).result)).toBe(
      "(a + c)x^2 + (b + 2)x + d",
    );
  });

  test("treats other symbols as coefficients", () => {
    const node = subtract(
      multiply.implicit("x", "y"),
      multiply.implicit("x", power("y", 2)),
    );
    expect(text(valid(collect(node, "x"), node).result)).toBe("(y - y^2)x");
    expect(valid(collect(node, "y"), node).steps).toEqual([]);
  });
});
