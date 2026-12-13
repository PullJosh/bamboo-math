import {
  add,
  factorial,
  integer,
  power,
  symbol,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { chars } from "../../chars.js";
import type { Node } from "@math-libraries/structs";
import { expectReadsBackExactly, written } from "../../fixtures/written.js";

const n = symbol("n");

describe("writing factorials", () => {
  test.each<[string, Node, string]>([
    ["of a symbol", factorial(n), "n!"],
    ["of a number", factorial(integer(5)), "5!"],
    ["of a sum", factorial(add(n, 1)), "(n+1)!"],
    ["of a negative", factorial(integer(-3)), "(−3)!"],
    ["of a power", factorial(power(n, 2)), "(n^{2})!"],
    // `n!!` would read as the double factorial.
    ["of a factorial", factorial(factorial(n)), "(n!)!"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test.each(["n!", "2n!", "(n+1)!", "−3!", "(n!)!"])(
    "reads back exactly as written: %s",
    (typed) => {
      expectReadsBackExactly(chars(typed));
    },
  );
});
