import { root, sqrt, symbol, type Node } from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { chars } from "../../chars.js";
import { bead } from "../../bead-type.js";
import { radical } from "../../bead-types.js";
import type { Strand } from "../../strand.js";
import { written, expectReadsBackExactly } from "../../fixtures/written.js";

const x = symbol("x");

describe("writing roots", () => {
  test.each<[string, Node, string]>([
    ["a square root", sqrt(3), "√{3}"],
    ["a square root with its index", sqrt.showIndex(3), "root{2}{3}"],
    ["a cube root", root(x, 3), "root{3}{x}"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  // Its style is written too, so it reads back identical, not only equal.
  test.each<[string, Strand]>([
    ["√x", [bead(radical, {}, { radicand: chars("x") })]],
    ["²√x", [bead(radical, {}, { radicand: chars("x"), index: chars("2") })]],
    ["∛x", [bead(radical, {}, { radicand: chars("x"), index: chars("3") })]],
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});
