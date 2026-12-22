import {
  add,
  constants,
  fraction,
  interval,
  negate,
  symbol,
  union,
  withStyle,
  type Node,
} from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import { chars } from "../../chars.js";
import { defaultGrammar } from "../../default-grammar.js";
import { expectReadsBackExactly, written } from "../../fixtures/written.js";
import { resolveGrammar } from "../../grammar.js";
import { parseStructs } from "../../parse-structs.js";
import { writeStrand } from "../../write-strand.js";

const { infinity } = constants;

describe("writing intervals", () => {
  test.each<[string, Node, string]>([
    ["closed", interval("[", 0, 1, "]"), "[0,1]"],
    ["half open", interval("[", 0, 1, ")"), "[0,1)"],
    ["open", interval("(", 0, 1, ")"), "(0,1)"],
    [
      "open, with brackets facing out",
      withStyle(interval("(", 0, 1, ")"), { openEnd: "outwardSquare" }),
      "]0,1[",
    ],
    [
      "half open, with a bracket facing out",
      withStyle(interval("[", 0, 1, ")"), { openEnd: "outwardSquare" }),
      "[0,1[",
    ],
    ["unbounded", interval("(", negate(infinity), 2, "]"), "(−∞,2]"],
    [
      "other ends",
      interval("[", fraction(1, 2), add(symbol("a"), 1), "]"),
      "[[1/2],a+1]",
    ],
    [
      "in a union",
      union(
        interval("(", negate(infinity), 0, ")"),
        interval("(", 0, infinity, ")"),
      ),
      "(−∞,0)∪(0,∞)",
    ],
  ])("%s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test.each(["[0,1]", "[0,1)", "(−∞,2]"])(
    "reads back exactly as written: %s",
    (typed) => {
      expectReadsBackExactly(chars(typed));
    },
  );

  test("an open interval reads back where round pairs are intervals", () => {
    const { parselets, writers } = resolveGrammar([
      defaultGrammar({ brackets: { roundPair: "interval" } }),
    ]);
    const open = interval("(", 0, 1, ")");
    const { result } = writeStrand(open, writers, {});
    expect(parseStructs(result, parselets, {}).result).toEqual(open);
  });
});
