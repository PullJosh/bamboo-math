import { describe, expect, test } from "vitest";
import { parseStructs, type PathStep } from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Closing brackets after an operand with no partner (#158), through `parseStructs`.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

describe("a closing bracket after an operand with no partner", () => {
  test.each([
    ["1)", [1, 2]],
    ["(1))", [3, 4]],
  ])("%s", (text, [start, end]) => {
    const { result, issues } = parsed(text);
    expect(result).toBeUndefined();
    expect(issues).toEqual([
      { kind: "unmatchedBracket", range: range([], start!, end!) },
    ]);
  });
});
