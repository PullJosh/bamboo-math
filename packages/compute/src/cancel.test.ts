import {
  add,
  call,
  constants,
  divide,
  grouped,
  multiply,
  power,
  subtract,
  toDebugString,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { cancel } from "./index.js";
import { expectSameValue } from "./testing.js";

const sin = call.bare(constants.sin, "x");

/** What `cancel` gives, as text, after checking it has the input's value. */
function cancelled(node: Node): string {
  const result = cancel(node);
  expectSameValue(node, result);
  return toDebugString(result);
}

describe("cancel", () => {
  test.each<[string, Node, string]>([
    ["a monomial", divide(power("x", 2), "x"), "x"],
    [
      "a difference of squares",
      divide(subtract(power("x", 2), 1), subtract("x", 1)),
      "x + 1",
    ],
    [
      "a factor left on each side",
      divide(
        add(power("x", 2), multiply.implicit(2, "x"), 1),
        subtract(power("x", 2), 1),
      ),
      "(x + 1) / (x - 1)",
    ],
    [
      "two trinomials",
      divide(
        add(subtract(power("x", 2), multiply.implicit(5, "x")), 6),
        subtract(power("x", 2), 4),
      ),
      "(x - 3) / (x + 2)",
    ],
    ["opposite factors", divide(subtract(1, "x"), subtract("x", 1)), "-1"],
    [
      "numbers only",
      divide(
        add(multiply.implicit(2, "x"), 2),
        add(multiply.implicit(4, "x"), 4),
      ),
      "1/2",
    ],
    [
      "numbers and powers",
      divide(multiply.implicit(6, "x"), multiply.implicit(4, power("x", 2))),
      "3 / (2x)",
    ],
    [
      "after factoring out the GCF",
      divide(subtract(power("x", 3), "x"), subtract(power("x", 2), "x")),
      "x + 1",
    ],
    ["a squared factor", divide(power(add("x", 1), 2), add("x", 1)), "x + 1"],
    [
      "more in the denominator",
      divide(add("x", 1), power(grouped(add("x", 1)), 2)),
      "1 / (x + 1)",
    ],
    ["an atom", divide(sin, sin), "1"],
    [
      "a sign left over",
      divide(subtract("x", 1), power(grouped(subtract(1, "x")), 2)),
      "-1 / (1 - x)",
    ],
    [
      "a cube over a trinomial",
      divide(add(power("x", 3), 1), add(subtract(power("x", 2), "x"), 1)),
      "x + 1",
    ],
    [
      "an atom beside a symbol",
      divide(
        multiply.implicit("x", sin),
        multiply.implicit(power("x", 2), sin),
      ),
      "1 / x",
    ],
    [
      "two variables",
      divide(subtract(power("x", 2), power("y", 2)), subtract("x", "y")),
      "x + y",
    ],
    ["inside a sum", add(1, divide(power("x", 2), "x")), "1 + x"],
  ])("%s", (_, node, expected) => {
    expect(cancelled(node)).toBe(expected);
  });

  test.each<[string, Node]>([
    ["nothing in common", divide(add("x", 1), add("x", 2))],
    ["a division by a number", divide("x", 2)],
    ["a zero numerator", divide(0, "x")],
    ["not a division", subtract(power("x", 2), 1)],
  ])("gives back the same node for %s", (_, node) => {
    expect(cancel(node)).toBe(node);
  });

  // Only printers read grouping (structs ADR 0001), so a factor keeps the
  // brackets it was written in, and cancel adds and strips none.
  test("a lone factor keeps the brackets it was written in", () => {
    const once = grouped(add("x", 1));
    expect(cancelled(divide(power(once, 2), add("x", 1)))).toBe("(x + 1)");
    const twice = grouped(grouped(add("x", 1)));
    expect(cancelled(divide(power(twice, 2), add("x", 1)))).toBe("((x + 1))");
  });

  test("only inside the subtree at `at`", () => {
    const node = add(divide(power("x", 2), "x"), divide(power("y", 2), "y"));
    expect(toDebugString(cancel(node, { at: ["args", 1] }))).toBe(
      "x^2 / x + y",
    );
  });
});
