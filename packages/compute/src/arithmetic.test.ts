import {
  add,
  decimal,
  divide,
  eq,
  grouped,
  integer,
  multiply,
  negate,
  power,
  rational,
  subtract,
  toDebugString,
  validate,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { simplifyArithmetic } from "./index.js";
import { expectSameValue } from "./testing.js";

function simplify(node: Node): Node {
  const result = simplifyArithmetic(node);
  expectSameValue(node, result);
  return result;
}

const text = (node: Node) => toDebugString(simplify(node));

describe("simplifyArithmetic", () => {
  test.each<[Node, string]>([
    [multiply(2, 3), "6"],
    [multiply.implicit("x", 1), "x"],
    [add("x", 0), "x"],
    [negate(negate("a")), "a"],
    [subtract(0, "x"), "-x"],
    [multiply(0, "x", "y"), "0"],
    [multiply(-1, "x"), "-x"],
    [divide(6, 3), "2"],
    [power(2, 3), "8"],
    [power("x", 1), "x"],
    [power("x", 0), "1"],
    [add("x", rational(-3)), "x - 3"],
    [subtract("x", rational(-3)), "x + 3"],
    [add(2, "x", 3), "5 + x"],
    [subtract(add("x", 2), 3), "x - 1"],
    [add(decimal("0.5"), decimal("0.25")), "0.75"],
    [
      add(multiply(2, 3), multiply("x", 1), 0, negate(negate("a"))),
      "6 + x + a",
    ],
    [multiply(-1, negate("x")), "x"],
  ])("%#: %s", (node, expected) => {
    expect(text(node)).toBe(expected);
  });

  test("works inside relations", () => {
    expect(text(eq(add("x", 0), subtract(5, rational(-2))))).toBe("x = 7");
  });

  test("nothing to do gives the same node", () => {
    const node = add(multiply.implicit(2, "x"), 1);
    expect(simplify(node)).toBe(node);
  });

  test("untouched subtrees keep their nodes and style", () => {
    const kept = grouped(power("y", "z"), "square");
    const node = add(multiply.dot(kept, 1), multiply(2, 3));
    const simplified = simplify(node);
    expect(simplified.kind === "apply" && simplified.args[0]).toBe(kept);
  });

  // Structs ADR 0001: compute treats any sum inside a sum alike, grouped or
  // not, and builds canonical shapes.
  test("reads through a grouped sum inside a sum", () => {
    expect(text(add(1, grouped(add(2, "x"))))).toBe("3 + x");
  });

  test("a negation of a number it works out is that number's negative", () => {
    const node = subtract("x", power(decimal("0.5"), 2));
    const simplified = simplify(node);
    expect(simplified).toEqual(add("x", decimal("-0.25")));
    expect(validate(simplified)).toEqual([]);
  });

  test("keeps how numbers were written", () => {
    expect(simplify(multiply(decimal("0.5"), 3))).toEqual(decimal("1.5"));
    expect(simplify(add(integer(2), integer(3)))).toEqual(integer(5));
  });

  test("acts only inside `at`", () => {
    const node = eq(add("x", 0), add("y", 0));
    const simplified = simplifyArithmetic(node, { at: ["operands", 1] });
    expect(toDebugString(simplified)).toBe("x + 0 = y");
  });

  test("throws for an `at` with no node", () => {
    expect(() => simplifyArithmetic(add("x", 0), { at: ["args", 5] })).toThrow(
      RangeError,
    );
  });
});
