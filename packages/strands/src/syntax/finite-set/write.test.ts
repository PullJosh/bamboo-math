import {
  emptySet,
  finiteSet,
  fraction,
  integer,
  symbol,
  tuple,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import { chars } from "../../chars.js";
import { expectReadsBackExactly, written } from "../../fixtures/written.js";

describe("writing finite sets", () => {
  test.each<[string, Node, string]>([
    ["two elements", finiteSet(integer(-2), integer(2)), "{−2,2}"],
    ["one element", finiteSet(symbol("x")), "{x}"],
    ["the empty set", finiteSet(), "{}"],
    ["the empty set written ∅", emptySet(), "{}"],
    ["a tuple element", finiteSet(tuple(1, 2)), "{(1,2)}"],
    ["a fraction element", finiteSet(fraction(1, 2)), "{[1/2]}"],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test.each(["{1,2,3}", "{x}", "{}", "{(1,2),(3,4)}", "{x+1,2x}"])(
    "reads back exactly as written: %s",
    (typed) => {
      expectReadsBackExactly(chars(typed));
    },
  );
});
