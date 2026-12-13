import { add, call, lambda, power, type Node } from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

// No parselet reads `↦` yet, so these only check what's written.
describe("writing lambdas", () => {
  test.each<[string, Node, string]>([
    ["of one parameter", lambda(["x"], power("x", 2)), "x↦x^{2}"],
    ["of two", lambda(["x", "y"], add("x", "y")), "(x,y)↦x+y"],
    ["in a sum", add(lambda(["x"], power("x", 2)), 3), "(x↦x^{2})+3"],
    ["called", call(lambda(["t"], power("t", 2)), 3), "(t↦t^{2})(3)"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
