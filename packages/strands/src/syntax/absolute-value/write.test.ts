import { abs, symbol, type Node } from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

const x = symbol("x");

describe("writing absolute values", () => {
  test.each<[string, Node, string]>([
    ["an absolute value", abs(x), "|x|"],
    ["an absolute value as a function", abs.function(x), "abs(x)"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
