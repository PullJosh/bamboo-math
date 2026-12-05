import {
  decimal,
  percent,
  rational,
  scientific,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { chars } from "../../chars.js";
import type { Strand } from "../../strand.js";
import { written, expectReadsBackExactly } from "../../fixtures/written.js";

describe("writing decimals", () => {
  test.each<[string, Node, string]>([
    ["a decimal", decimal("0.50"), "0.50"],
    ["a negative decimal", decimal("-2.5"), "−2.5"],
    ["a decimal with no leading zero", decimal(".5"), ".5"],
    ["a decimal with a trailing point", decimal("30."), "30."],
    [
      "a decimal that can't be one",
      withStyle(rational(1, 3), { notation: "decimal" }),
      "[1/3]",
    ],
    ["a percent", percent("12.5"), "12.5%"],
    ["scientific notation", scientific("1.20", 3), "1.20×10^{3}"],
    ["a small number, scientific", scientific("1.2", -3), "1.2×10^{−3}"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  // Its style is written too, so it reads back identical, not only equal.
  test.each<[string, Strand]>([
    ["0.50", chars("0.50")],
    [".5", chars(".5")],
    ["30.", chars("30.")],
    ["−0.50", chars("−0.50")],
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});
