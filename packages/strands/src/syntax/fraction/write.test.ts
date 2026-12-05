import {
  constants,
  divide,
  fraction as fractionOf,
  rational,
  symbol,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { chars } from "../../chars.js";
import { bead } from "../../bead-type.js";
import { fraction } from "../../bead-types.js";
import type { Strand } from "../../strand.js";
import { written, expectReadsBackExactly } from "../../fixtures/written.js";

const x = symbol("x");
const over = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

describe("writing fractions", () => {
  test.each<[string, Node, string]>([
    ["a fraction", fractionOf(1, 3), "[1/3]"],
    ["a negative fraction", rational(-1, 2), "−[1/2]"],
    ["a fraction with its minus on top", fractionOf(-1, 2), "[−1/2]"],
    ["a fraction as written", fractionOf(2, 4), "[2/4]"],
    ["π over 2", divide(constants.pi, 2), "[π/2]"],
    ["a slash, as a fraction bar", divide.slash(1, x), "[1/x]"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  // Its style is written too, so it reads back identical, not only equal.
  test.each<[string, Strand]>([
    ["2/4", [over("2", "4")]],
    ["(−1)/2", [over("−1", "2")]],
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});
