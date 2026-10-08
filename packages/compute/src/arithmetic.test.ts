import {
  add,
  decimal,
  divide,
  eq,
  grouped,
  identical,
  integer,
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
  describeStep,
  describeStepText,
  simplifyArithmetic,
  type Computation,
  type Step,
} from "./index.js";
import { expectValidTrace } from "./testing.js";

function simplify(node: Node): Computation<Step> {
  const computation = simplifyArithmetic(node);
  expectValidTrace(computation, node);
  return computation;
}

const result = (node: Node) => toDebugString(simplify(node).result);
const rules = (node: Node) => simplify(node).steps.map((s) => s.rule);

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
  ])("%#: %s", (node, expected) => {
    expect(result(node)).toBe(expected);
  });

  test("evaluates numbers bottom-up, one step per rewrite", () => {
    const node = add(multiply(2, 3), multiply("x", 1), 0, negate(negate("a")));
    expect(rules(node)).toEqual([
      "arithmetic.multiply",
      "arithmetic.multiplyByOne",
      "arithmetic.doubleNegation",
      "arithmetic.addZero",
    ]);
    expect(result(node)).toBe("6 + x + a");
  });

  test("steps point at the part they rewrote, in whole-root snapshots", () => {
    const node = eq(add("x", 0), multiply(2, 3));
    const { steps } = simplify(node);
    expect(steps.map((s) => s.at)).toEqual([
      ["operands", 0],
      ["operands", 1],
    ]);
    expect(identical(steps[1]!.before, steps[0]!.after)).toBe(true);
    expect(steps[1]!.highlights).toEqual([
      {
        before: [
          ["operands", 1, "args", 0],
          ["operands", 1, "args", 1],
        ],
        after: [["operands", 1]],
      },
    ]);
  });

  test("works inside relations", () => {
    expect(result(eq(add("x", 0), subtract(5, rational(-2))))).toBe("x = 7");
  });

  test("nothing to do gives the same node and no steps", () => {
    const node = add(multiply.implicit(2, "x"), 1);
    const computation = simplify(node);
    expect(computation.result).toBe(node);
    expect(computation.steps).toEqual([]);
  });

  test("untouched subtrees keep their nodes and style", () => {
    const kept = grouped(add("y", 1), "square");
    const node = add(multiply.dot(kept, 1), multiply(2, 3));
    const { result: simplified } = simplify(node);
    expect(simplified.kind === "apply" && simplified.args[0]).toBe(kept);
  });

  test("keeps how numbers were written", () => {
    expect(simplify(multiply(decimal("0.5"), 3)).result).toEqual(
      decimal("1.5"),
    );
    expect(simplify(add(integer(2), integer(3))).result).toEqual(integer(5));
  });

  test("acts only inside `at`", () => {
    const node = eq(add("x", 0), add("y", 0));
    const { result: simplified } = simplifyArithmetic(node, {
      at: ["operands", 1],
    });
    expect(toDebugString(simplified)).toBe("x + 0 = y");
  });

  test("describes every step in words and math", () => {
    const { steps } = simplify(add(multiply(2, 3), multiply("x", 1)));
    expect(steps.map((s) => describeStepText(s))).toEqual([
      "Multiply the numbers: 2 × 3 = 6",
      "Multiplying by 1 changes nothing",
    ]);
    expect(describeStep(steps[0]!)).toEqual([
      "Multiply the numbers: ",
      { math: eq(multiply.times(2, 3), 6) },
    ]);
  });
});
