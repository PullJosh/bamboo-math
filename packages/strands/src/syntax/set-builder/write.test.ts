import {
  add,
  constants,
  gt,
  multiply,
  setBuilder,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

// No parselet reads a set-builder yet, so these only check what's written.
describe("writing set-builders", () => {
  test.each<[string, Node, string]>([
    [
      "with a domain",
      setBuilder(multiply(2, "k"), [["k", constants.integers]]),
      "{2k|k∈ℤ}",
    ],
    ["with a condition", setBuilder("x", ["x"], [gt("x", 0)]), "{x|x,x>0}"],
    [
      "with a colon",
      withStyle(setBuilder(add("k", 1), [["k", constants.naturals]]), {
        separator: "colon",
      }),
      "{k+1:k∈ℕ}",
    ],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
