import { integer, type Node } from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

describe("writing integers", () => {
  test.each<[string, Node, string]>([
    ["an integer", integer(42), "42"],
    ["a negative integer", integer(-3), "−3"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
