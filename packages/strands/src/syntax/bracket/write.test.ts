import {
  add,
  fraction as fractionOf,
  grouped,
  multiply,
  symbol,
  tuple,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { chars } from "../../chars.js";
import type { Strand } from "../../strand.js";
import { written, expectReadsBackExactly } from "../../fixtures/written.js";

const x = symbol("x");

describe("writing brackets and tuples", () => {
  test.each<[string, Node, string]>([
    ["a point", tuple(1, fractionOf(1, 2)), "(1,[1/2])"],
    [
      "a tuple in square brackets",
      withStyle(tuple(1, 2, 3), { brackets: "square" }),
      "[1,2,3]",
    ],
    ["a point in brackets", grouped(tuple(1, 2)), "((1,2))"],
    ["a node in brackets", grouped(x), "(x)"],
    ["a node in two pairs of brackets", grouped(grouped(x)), "((x))"],
    ["square brackets", multiply(2, grouped(add(x, 1), "square")), "2[x+1]"],
    // Braces would read back as a set, so curly brackets are written round.
    ["curly inside square", grouped(grouped(x, "curly"), "square"), "[(x)]"],
    [
      "a tuple in curly brackets",
      withStyle(tuple(1, 2), { brackets: "curly" }),
      "(1,2)",
    ],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  // Its style is written too, so it reads back identical, not only equal.
  test.each<[string, Strand]>([
    ["(1,2)", chars("(1,2)")],
    ["[1,2,3]", chars("[1,2,3]")],
    ["((1,2))", chars("((1,2))")],
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});
