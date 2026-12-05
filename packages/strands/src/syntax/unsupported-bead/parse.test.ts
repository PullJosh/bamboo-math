import { describe, expect, test } from "vitest";
import {
  bead,
  integral,
  limit,
  parseStructs,
  piecewise,
  sum,
  type Strand,
} from "../../index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Bead types structs has no kind for yet, through `parseStructs`.

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

describe("unsupported beads", () => {
  const parsedStrand = (strand: Strand) =>
    parseStructs(strand, defaultGrammarParselets, {});

  test.each([
    ["sum", bead(sum)],
    ["integral", bead(integral)],
    ["limit", bead(limit)],
    ["piecewise", bead(piecewise, { separator: "," })],
  ])("a %s bead is unsupported", (_, unsupported) => {
    const { result, issues, fragments } = parsedStrand([unsupported]);
    expect(result).toBeUndefined();
    expect(issues).toEqual([
      { kind: "unsupported", range: range(0, 1), beadType: unsupported.type },
    ]);
    expect(fragments).toEqual([]);
  });
});
