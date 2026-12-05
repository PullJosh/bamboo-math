import { mixed, type Node } from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { chars } from "../../chars.js";
import { bead } from "../../bead-type.js";
import { fraction } from "../../bead-types.js";
import type { Strand } from "../../strand.js";
import { written, expectReadsBackExactly } from "../../fixtures/written.js";

const over = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

describe("writing mixed numbers", () => {
  test.each<[string, Node, string]>([
    ["a mixed number", mixed(3, 5, 8), "3[5/8]"],
    ["a negative mixed number", mixed(-3, 2, 4), "−3[2/4]"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  // Its style is written too, so it reads back identical, not only equal.
  test.each<[string, Strand]>([
    ["3 2/4", [...chars("3"), over("2", "4")]],
    ["−3 5/8", [...chars("−3"), over("5", "8")]],
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});
