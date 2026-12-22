import {
  and,
  eq,
  gt,
  lt,
  not,
  or,
  symbol,
  withStyle,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

const x = symbol("x");
const y = symbol("y");
const p = symbol("p");

// No parselet reads these signs yet, so these only check what's written.
describe("writing logic", () => {
  test.each<[string, Node, string]>([
    ["and", and(gt(x, 0), lt(y, 1)), "x>0∧y<1"],
    ["or", or(eq(x, 1), eq(x, 2), eq(x, 3)), "x=1∨x=2∨x=3"],
    ["not", not(p), "¬p"],
    ["not a relation", not(gt(x, 0)), "¬(x>0)"],
    ["and in or", or(p, and(x, y)), "p∨x∧y"],
    ["or in and", and(p, or(x, y)), "p∧(x∨y)"],
    ["not in and", and(not(p), x), "¬p∧x"],
    ["not an and", not(and(x, y)), "¬(x∧y)"],
    ["in words", withStyle(and(x, y), { notation: "words" }), "x∧y"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
