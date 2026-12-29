import {
  add,
  constants,
  limit,
  multiply,
  negate,
  power,
  product,
  summation,
  symbol,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { bead } from "../../bead-type.js";
import { product as productBead, subsup, sum } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { Strand } from "../../strand.js";
import { expectReadsBackExactly, written } from "../../fixtures/written.js";

const [n, m] = [symbol("n"), symbol("m")];
const overN = (body: Node) => summation(body, n, 1, 5);

describe("writing sums in sigma notation", () => {
  test.each<[string, Node, string]>([
    ["of a power", overN(power(n, 2)), "∑_{n=1}^{5}n^{2}"],
    ["of a sum, bracketed", overN(add(n, 1)), "∑_{n=1}^{5}(n+1)"],
    ["of a negative", overN(negate(n)), "∑_{n=1}^{5}−n"],
    ["to ∞", summation(n, n, 1, constants.infinity), "∑_{n=1}^{∞}n"],
    ["plus the index", add(overN(n), n), "∑_{n=1}^{5}n+n"],
    ["squared, bracketed", power(overN(n), 2), "(∑_{n=1}^{5}n)^{2}"],
    ["times a symbol before it", multiply(m, overN(n)), "m∑_{n=1}^{5}n"],
    // It would take the factor after it, so it's bracketed.
    ["times a symbol after it", multiply(overN(n), m), "(∑_{n=1}^{5}n)m"],
    [
      "ending a factor with another after it",
      multiply(negate(overN(n)), m),
      "(−∑_{n=1}^{5}n)m",
    ],
    [
      "a product over an index",
      product(power(n, 2), n, 1, 5),
      "∏_{n=1}^{5}n^{2}",
    ],
    [
      "a product over an index of a sum, bracketed",
      product(add(n, 1), n, 1, 5),
      "∏_{n=1}^{5}(n+1)",
    ],
    [
      "a product over an index times a symbol after it",
      multiply(product(n, n, 1, 5), m),
      "(∏_{n=1}^{5}n)m",
    ],
    ["a limit does the same", multiply(limit(n, n, 1), m), "(lim_{n→1}n)m"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  const sigma = bead(sum, {}, { lower: chars("n=1"), upper: chars("5") });
  test.each<[string, Strand]>([
    [
      "∑n²+n",
      [
        sigma,
        ...chars("n"),
        bead(subsup, {}, { sup: chars("2") }),
        ...chars("+n"),
      ],
    ],
    [
      "∑i",
      [
        bead(sum, {}, { lower: chars("i=1"), upper: chars("5") }),
        ...chars("i"),
      ],
    ],
    ["∑(n+1)", [sigma, ...chars("(n+1)")]],
    [
      "2∏n+n",
      [
        ...chars("2"),
        bead(productBead, {}, { lower: chars("n=1"), upper: chars("5") }),
        ...chars("n+n"),
      ],
    ],
    ["∑−n", [sigma, ...chars("−n")]],
    ["2∑n", [...chars("2"), sigma, ...chars("n")]],
    ["(∑n)m", [...chars("("), sigma, ...chars("n)m")]],
    ["∑n×2", [sigma, ...chars("n×2")]],
  ])("reads back exactly as written: %s", (_, typed) => {
    expectReadsBackExactly(typed);
  });
});
