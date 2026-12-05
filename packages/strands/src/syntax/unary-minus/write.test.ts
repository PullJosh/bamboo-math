import { multiply, negate, symbol, type Node } from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

const x = symbol("x");

describe("writing a leading minus", () => {
  test.each<[string, Node, string]>([
    ["a negated product", negate(multiply(2, x)), "−2x"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
