import { describe, expect, test } from "vitest";
import {
  add,
  decimal,
  integer,
  multiply,
  type Node,
} from "@math-libraries/structs";
import { parseStructs, type PathStep, type Strand } from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Decimals (#156), through `parseStructs`. Expected structs are written by
// hand from #150's mappings.

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

// Beads with slots, and decimals (#156), through `parseStructs`. Expected
// structs are written by hand from #150's mappings.

const parsed = (strand: Strand) =>
  parseStructs(strand, defaultGrammarParselets, {});

describe("decimals", () => {
  test.each<[string, Node]>([
    ["3.14", decimal("3.14")],
    [".5", decimal(".5")],
    ["30.", decimal("30.")],
    ["0.50", decimal("0.50")],
    ["1+.5", add(integer(1), decimal(".5"))],
    ["2×0.1", multiply.times(integer(2), decimal("0.1"))],
  ])("%s", (text, expected) => {
    expect(parsed(chars(text)).result).toEqual(expected);
  });

  test.each(["1.2.3", "1..2", ".", "1+."])("%s doesn't parse", (text) => {
    expect(parsed(chars(text)).result).toBeUndefined();
  });

  test("a second point is unexpected", () => {
    const { issues, fragments } = parsed(chars("1.2.3"));
    expect(issues).toEqual([{ kind: "unexpected", range: range([], 3, 4) }]);
    expect(fragments).toEqual([
      { result: decimal("1.2"), range: range([], 0, 3) },
      { result: integer(3), range: range([], 4, 5) },
    ]);
  });

  test("a decimal is from all its digits and its point", () => {
    expect(parsed(chars("1+3.14")).rangeAt(["args", 1])).toEqual(
      range([], 2, 6),
    );
  });
});
