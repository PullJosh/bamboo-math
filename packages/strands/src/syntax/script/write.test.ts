import {
  add,
  divide,
  integer,
  power,
  scientific,
  symbol,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

const x = symbol("x");

describe("writing powers", () => {
  test.each<[string, Node, string]>([
    [
      "a power of scientific notation",
      power(scientific("2", 3), 2),
      "(2×10^{3})^{2}",
    ],
    ["a power of a sum", power(add(x, 1), 2), "(x+1)^{2}"],
    ["a power of a negative", power(integer(-2), x), "(−2)^{x}"],
    ["a power of an obelus", power(divide.obelus(6, 3), 2), "(6÷3)^{2}"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
