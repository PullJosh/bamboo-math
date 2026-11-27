import { describe, expect, test } from "vitest";
import {
  add,
  eq,
  integer,
  lt,
  multiply,
  symbol,
  system,
} from "@math-libraries/structs";
import {
  bead,
  parseStructs,
  system as systemBead,
  type PathStep,
  type Strand,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Systems (#158), through `parseStructs`. Expected structs are written by
// hand from #150's mappings.

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

const x = symbol("x");
const y = symbol("y");

describe("systems", () => {
  /** A system bead with the text of each equation. */
  const lines = (...equations: string[]) =>
    bead(
      systemBead,
      {},
      { equations: equations.map((text) => ({ equation: chars(text) })) },
    );
  const line = (item: number) => ({
    bead: 2,
    array: "equations",
    item,
    slot: "equation",
  });
  const parseBeads = (strand: Strand) =>
    parseStructs(strand, defaultGrammarParselets, {});

  test("a system bead of equations is a system", () => {
    const parsedSystem = parseBeads([...chars("2×"), lines("x+y=2", "x<y")]);
    expect(parsedSystem.result).toEqual(
      multiply.times(integer(2), system(eq(add(x, y), integer(2)), lt(x, y))),
    );
    expect(
      parsedSystem.rangeAt(["args", 1, "relations", 1, "operands", 1]),
    ).toEqual(range([line(1)], 2, 3));
  });

  test("a system slot that isn't a relation is an issue", () => {
    const { result, issues } = parseBeads([lines("x=1", "2")]);
    expect(result).toBeUndefined();
    expect(issues).toEqual([{ kind: "notARelation", range: range([], 0, 1) }]);
  });
});
