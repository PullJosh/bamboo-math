import { describe, expect, test } from "vitest";
import {
  bead,
  defineUnsupportedBeadParselet,
  integral,
  limit,
  parseStructs,
  piecewise,
  sum,
  type Strand,
} from "../../index.js";
import { defaultGrammarParselets } from "../../fixtures/index.js";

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

  test("an unsupported-bead parselet makes only its own bead types unsupported", () => {
    const parselets = [defineUnsupportedBeadParselet(sum)];
    expect(parseStructs([bead(sum)], parselets, {}).issues).toEqual([
      { kind: "unsupported", range: range(0, 1), beadType: "sum" },
    ]);
    expect(parseStructs([bead(integral)], parselets, {}).issues).toEqual([
      { kind: "unexpected", range: range(0, 1) },
    ]);
  });
});
