import {
  add,
  call,
  constants,
  divide,
  integral,
  multiply,
  negate,
  power,
  symbol,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { bead } from "../../bead-type.js";
import { integral as integralBead, subsup } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { Strand } from "../../strand.js";
import { expectReadsBackExactly, written } from "../../fixtures/written.js";

const [x, y] = [symbol("x"), symbol("y")];
const sq = (n: Node) => power(n, 2);

describe("writing integrals", () => {
  test.each<[string, Node, string]>([
    ["an indefinite integral", integral(sq(x), x), "∫x^{2}dx"],
    ["a definite integral", integral(sq(x), x, 0, 1), "∫_{0}^{1}x^{2}dx"],
    ["a sum, unbracketed", integral(add(sq(x), 1), x), "∫x^{2}+1dx"],
    ["an integrand of 1, left out", integral(1, x), "∫dx"],
    ["a quotient", integral(divide(1, x), x), "∫[1/x]dx"],
    [
      "a function, unbracketed",
      integral(call.bare(constants.sin, x), x),
      "∫sinxdx",
    ],
    [
      "nested, inside out",
      integral(integral(multiply(x, y), x), y),
      "∫∫xydxdy",
    ],
    ["plus a number", add(integral(x, x), 3), "∫xdx+3"],
    ["times a symbol after it", multiply(integral(x, x), y), "∫xdxy"],
    ["times a symbol before it", multiply(y, integral(x, x)), "y∫xdx"],
    ["negated", negate(integral(x, x)), "−∫xdx"],
    ["squared, bracketed", sq(integral(x, x)), "(∫xdx)^{2}"],
    [
      "an infinite bound",
      integral(divide(1, sq(x)), x, 1, constants.infinity),
      "∫_{1}^{∞}[1/x^{2}]dx",
    ],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test.each<[string, Strand]>([
    [
      "∫x²dx",
      [
        bead(integralBead),
        ...chars("x"),
        bead(subsup, {}, { sup: chars("2") }),
        ...chars("dx"),
      ],
    ],
    [
      "∫₀¹x²+1dx+3",
      [
        bead(integralBead, {}, { lower: chars("0"), upper: chars("1") }),
        ...chars("x"),
        bead(subsup, {}, { sup: chars("2") }),
        ...chars("+1dx+3"),
      ],
    ],
    ["∫sin x dx", [bead(integralBead), ...chars("sinxdx")]],
    [
      "∫∫xy dx dy",
      [bead(integralBead), bead(integralBead), ...chars("xydxdy")],
    ],
    ["∫x dx·y", [bead(integralBead), ...chars("xdxy")]],
    ["∫dt", [bead(integralBead), ...chars("dt")]],
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});
