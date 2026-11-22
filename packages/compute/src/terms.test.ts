import {
  add,
  call,
  constants,
  decimal,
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
import { collect, combineLikeTerms, expand } from "./index.js";
import { expectSameValue } from "./testing.js";

/** `result`, after checking it has the value of `input`. */
const valid = (input: Node, result: Node) => {
  expectSameValue(input, result);
  return result;
};
const text = (node: Node) => toDebugString(node);
const sinX = call.bare(constants.sin, "x");
const x2 = power("x", 2);

describe("combineLikeTerms", () => {
  const combine = (node: Node) => valid(node, combineLikeTerms(node));

  test.each<[Node, string]>([
    [add(multiply.implicit(3, "x"), 5, multiply.implicit(2, "x")), "5x + 5"],
    [
      add(
        multiply.implicit(fraction(1, 2), "x"),
        multiply.implicit(fraction(1, 3), "x"),
      ),
      "5/6 · x",
    ],
    [add(multiply.implicit(3, sinX), multiply.implicit(2, sinX)), "5sin x"],
    [add(multiply.implicit(2, sqrt(2)), sqrt(2)), "3root(2, 2)"],
    [
      add(multiply.implicit("x", "y"), multiply.implicit(2, "y", "x"), "x"),
      "3xy + x",
    ],
    [subtract(add("x", x2), multiply.implicit(2, "x")), "x^2 - x"],
    [add(5, "x", x2, multiply.implicit(2, "x")), "x^2 + 3x + 5"],
    [
      subtract(add(multiply.implicit(3, "x"), 5), multiply.implicit(3, "x")),
      "5",
    ],
    [subtract("x", "x"), "0"],
  ])("%#: %s", (node, expected) => {
    expect(text(combine(node))).toBe(expected);
  });

  test("keeps untouched terms", () => {
    const untouched = multiply.dot(7, "y");
    const node = add("x", untouched, "x");
    const result = combine(node);
    expect(text(result)).toBe("2x + 7 · y");
    expect(nodeAt(result, ["args", 1])).toBe(untouched);
  });

  // Only printers read grouping (structs ADR 0001): a sum compute rebuilds is
  // a new sum, and a printer puts it in brackets where it needs them.
  test("combines the terms of a grouped sum inside a sum", () => {
    const node = multiply.implicit(2, grouped(add("x", grouped(add("x", 1)))));
    expect(text(combine(node))).toBe("2(2x + 1)");
  });

  test("works inside equations and with `at`", () => {
    const node = eq(add("x", "x"), add("y", "y"));
    expect(text(combine(node))).toBe("2x = 2y");
    const one = valid(node, combineLikeTerms(node, { at: ["operands", 1] }));
    expect(text(one)).toBe("x + x = 2y");
  });

  test("reads a sum written in pieces as one sum", () => {
    expect(text(combine(add(subtract(add("x", 1), "x"), "x")))).toBe("x + 1");
  });

  test("nothing to do gives the same node", () => {
    const node = add("x", "y", 1);
    expect(combine(node)).toBe(node);
  });
});

describe("expand", () => {
  const xPlus = (n: number) => grouped(add("x", n));
  const xMinus = (n: number) => grouped(subtract("x", n));
  const expanded = (node: Node) => text(valid(node, expand(node)));

  test.each<[Node, string]>([
    [multiply.implicit(xPlus(2), xMinus(3)), "x^2 - x - 6"],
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
    [multiply.implicit(sinX, xPlus(1)), "x · sin x + sin x"],
    [add("x", multiply.implicit(2, xPlus(1))), "3x + 2"],
    [multiply.dot(decimal("0.5"), xPlus(3)), "0.5x + 1.5"],
    [call.bare(constants.sin, multiply.implicit(2, xPlus(1))), "sin (2x + 2)"],
  ])("%#: %s", (node, expected) => {
    expect(expanded(node)).toBe(expected);
  });

  test("`combine: false` keeps every partial product, in order", () => {
    const node = multiply.implicit(xPlus(2), xMinus(3));
    expect(text(valid(node, expand(node, { combine: false })))).toBe(
      "x^2 - 3x + 2x - 6",
    );
  });

  test("expands both sides of an equation", () => {
    const node = eq(
      multiply.implicit(xPlus(1), xPlus(1)),
      multiply.implicit(2, xPlus(3)),
    );
    expect(expanded(node)).toBe("x^2 + 2x + 1 = 2x + 6");
  });

  test("expands only inside `at`", () => {
    const node = eq(
      multiply.implicit(xPlus(1), xPlus(1)),
      multiply.implicit(2, xPlus(3)),
    );
    expect(text(valid(node, expand(node, { at: ["operands", 1] })))).toBe(
      "(x + 1)(x + 1) = 2x + 6",
    );
  });

  test("leaves expressions with nothing to multiply out as they were", () => {
    const untouched = add(multiply.dot(3, "x"), 1);
    const node = eq(untouched, multiply.implicit(2, xPlus(1)));
    const result = expand(node);
    expect(result.kind === "relation" && result.operands[0]).toBe(untouched);
    expect(expand(untouched)).toBe(untouched);
  });
});

describe("collect", () => {
  const collected = (node: Node, variable: string) =>
    text(valid(node, collect(node, variable)));

  test.each<[Node, string, string]>([
    [
      add(multiply.implicit("a", "x"), multiply.implicit("b", "x"), "c"),
      "x",
      "(a + b)x + c",
    ],
    [
      add(
        multiply.implicit("a", x2),
        multiply.implicit("b", "x"),
        multiply.implicit("c", x2),
        "d",
        multiply.implicit(2, "x"),
      ),
      "x",
      "(a + c)x^2 + (b + 2)x + d",
    ],
    [
      subtract(
        multiply.implicit("x", "y"),
        multiply.implicit("x", power("y", 2)),
      ),
      "x",
      "(y - y^2)x",
    ],
  ])("%#: by %s", (node, variable, expected) => {
    expect(collected(node, variable)).toBe(expected);
  });

  test("nothing to collect gives the same node", () => {
    const node = subtract(
      multiply.implicit("x", "y"),
      multiply.implicit("x", power("y", 2)),
    );
    expect(collect(node, "y")).toBe(node);
  });
});

// Structs ADR 0002: a product compute builds has no sign style, which
// printers write in textbook form, rather than a copied `implicit`.
test("products compute builds have no sign style", () => {
  const input = add(multiply.implicit(2, "x"), multiply.implicit(3, "x"));
  expect(combineLikeTerms(input)).toEqual(multiply(5, "x"));
  expect(expand(multiply.implicit(2, grouped(add("x", 1))))).toEqual(
    add(multiply(2, "x"), 2),
  );
});
