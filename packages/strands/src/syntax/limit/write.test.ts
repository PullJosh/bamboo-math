import {
  add,
  call,
  constants,
  divide,
  limit,
  negate,
  power,
  symbol,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { written } from "../../fixtures/written.js";

const x = symbol("x");
const t = symbol("t");

// No parselet reads a limit yet, so these only check what's written.
describe("writing limits", () => {
  test.each<[string, Node, string]>([
    ["of a quotient", limit(divide(1, t), t, 0), "lim_{t→0}[1/t]"],
    [
      "of a call",
      limit(divide(call(constants.sin, x), x), x, 0),
      "lim_{x→0}[sin(x)/x]",
    ],
    ["of a power", limit(power(t, 2), t, x), "lim_{t→x}t^{2}"],
    ["of a sum", limit(add(x, 1), x, 2), "lim_{x→2}(x+1)"],
    [
      "from the right",
      limit(divide(1, x), x, 0, "right"),
      "lim_{x→0^{+}}[1/x]",
    ],
    ["from the left", limit(divide(1, x), x, 0, "left"), "lim_{x→0^{−}}[1/x]"],
    [
      "at minus infinity",
      limit(divide(1, x), x, negate(constants.infinity)),
      "lim_{x→−∞}[1/x]",
    ],
    ["squared", power(limit(x, x, 2), 2), "(lim_{x→2}x)^{2}"],
    ["in a sum", add(limit(x, x, 2), 1), "lim_{x→2}x+1"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });
});
