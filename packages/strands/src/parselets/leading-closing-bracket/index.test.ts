import { describe, expect, test } from "vitest";
import {
  bead,
  fraction as fractionBead,
  parseStructs,
  type PathStep,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Closing brackets at the start of a strand (#158), through `parseStructs`.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

describe("a closing bracket at the start of a strand", () => {
  test.each([
    [")", [0, 1]],
    [")1", [0, 1]],
    ["]x", [0, 1]],
  ])("%s", (text, [start, end]) => {
    const { result, issues } = parsed(text);
    expect(result).toBeUndefined();
    expect(issues).toEqual([
      { kind: "unmatchedBracket", range: range([], start!, end!) },
    ]);
  });

  test("a closing bracket at the start of a slot is unmatched", () => {
    const strand = [
      bead(
        fractionBead,
        {},
        { numerator: chars(")"), denominator: chars("2") },
      ),
    ];
    expect(parseStructs(strand, defaultGrammarParselets, {}).issues).toEqual([
      {
        kind: "unmatchedBracket",
        range: range([{ bead: 0, slot: "numerator" }], 0, 1),
      },
    ]);
  });

  test("a closing bracket after an operator leaves the operator's issue", () => {
    // Only a closing bracket at the start of a strand surely has no partner:
    // after skipping the `(` of `(1+)`, its `)` has one.
    expect(parsed("1+)").issues[0]).toEqual({
      kind: "missingOperand",
      range: range([], 1, 2),
    });
    expect(parsed("(1+)").issues.map((issue) => issue.kind)).not.toContain(
      "unmatchedBracket",
    );
  });
});
