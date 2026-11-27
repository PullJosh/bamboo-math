import { describe, expect, test } from "vitest";
import { integer, matrix, symbol, validate } from "@math-libraries/structs";
import {
  bead,
  matrix as matrixBead,
  parseStructs,
  type PathStep,
  type Strand,
} from "../../index.js";
import { chars } from "../../fixtures/index.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Matrix beads (#158), through `parseStructs`. Expected structs are written by
// hand from #150's mappings.

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

const x = symbol("x");

describe("matrices", () => {
  /** A matrix bead with the text of each entry, row by row. */
  const grid = (...rows: string[][]) =>
    bead(
      matrixBead,
      {},
      { cells: rows.map((row) => row.map((text) => ({ entry: chars(text) }))) },
    );
  const cell = (row: number, col: number) => ({
    bead: 0,
    array: "cells",
    row,
    col,
    slot: "entry",
  });
  const parseBeads = (strand: Strand) =>
    parseStructs(strand, defaultGrammarParselets, {});

  test("a matrix bead is a matrix", () => {
    expect(parseBeads([grid(["1", "x"], ["2", "3"])]).result).toEqual(
      matrix([
        [integer(1), x],
        [integer(2), integer(3)],
      ]),
    );
  });

  test("a matrix entry's range is in its slot", () => {
    expect(parseBeads([grid(["1", "x+1"])]).rangeAt(["rows", 0, 1])).toEqual(
      range([cell(0, 1)], 0, 3),
    );
  });

  test("a ragged matrix bead is a ragged matrix, which validate reports", () => {
    const { result } = parseBeads([grid(["1", "2"], ["3"])]);
    expect(result).toEqual(matrix([[integer(1), integer(2)], [integer(3)]]));
    expect(validate(result!).map(({ kind }) => kind)).toEqual(["raggedMatrix"]);
  });

  test("a blank matrix entry is empty", () => {
    expect(parseBeads([grid(["1", ""])]).issues).toEqual([
      { kind: "empty", range: range([cell(0, 1)], 0, 0) },
    ]);
  });
});
