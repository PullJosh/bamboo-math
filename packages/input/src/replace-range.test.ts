import { describe, expect, test } from "vitest";
import {
  bead,
  fraction,
  matrix,
  type Position,
  type SlotArrayItem,
} from "@math-libraries/strands";
import { charOf } from "./strand-helpers.js";
import { chars } from "./fixtures/index.js";
import { at, caret, inCell, inSlot, select } from "./fixtures/scenarios.js";
import { fixtureConfig } from "./fixtures/plugin.js";
import { replaceRange } from "./edit.js";
import { resizeGrid } from "./slot-arrays.js";
import type { Selection } from "./selection.js";
import { createState } from "./state.js";

const config = fixtureConfig;

describe("replaceRange", () => {
  // x=3.5+y, with 3.5 at gaps 2 to 5, replaced by 10.25: one bead longer.
  const root = chars("x=3.5+y");
  const number = { path: [], start: 2, end: 5 };

  test.each<[string, Selection, Selection]>([
    ["a caret before the range stays", caret(1), caret(1)],
    ["a caret at the range's start stays", caret(2), caret(2)],
    ["a caret inside goes to the replacement's end", caret(3), caret(7)],
    ["a caret at the range's end shifts", caret(5), caret(7)],
    ["a caret after the range shifts", caret(7), caret(9)],
    [
      "a selection around the range keeps both ends",
      select(at(0), at(7)),
      select(at(0), at(9)),
    ],
  ])("%s", (_, before, after) => {
    const state = { ...createState(root), selection: before };
    const replaced = replaceRange(state, number, chars("10.25"));
    expect(replaced.root).toEqual(chars("x=10.25+y"));
    expect(replaced.selection).toEqual(after);
  });

  test("shifts a position inside a later bead, and leaves other strands", () => {
    // 3.5 a/b, with the caret in the numerator, and 3.5 replaced by 4.
    const state = {
      ...createState([
        ...chars("3.5"),
        bead(fraction, {}, { numerator: chars("a"), denominator: chars("b") }),
      ]),
      selection: caret(1, inSlot(3, "numerator")),
    };
    const replaced = replaceRange(
      state,
      { path: [], start: 0, end: 3 },
      chars("4"),
    );
    expect(replaced.selection).toEqual(caret(1, inSlot(1, "numerator")));
  });

  test("moves a position in a replaced bead to the replacement's end", () => {
    const state = {
      ...createState([
        bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
      ]),
      selection: caret(1, inSlot(0, "denominator")),
    };
    const replaced = replaceRange(
      state,
      { path: [], start: 0, end: 1 },
      chars("0.5"),
    );
    expect(replaced.selection).toEqual(caret(3));
  });

  test("throws for a range past the end of its strand", () => {
    expect(() =>
      replaceRange(
        createState(chars("12")),
        { path: [], start: 0, end: 3 },
        [],
      ),
    ).toThrow(/past the end of its strand/);
  });
});

describe("resizeGrid", () => {
  /** A matrix whose cells hold their row and column, as "rc". */
  const matrixOf = (rows: number, cols: number) =>
    bead(
      matrix,
      {},
      {
        cells: Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (__, c) => ({
            entry: chars(`${r}${c}`),
          })),
        ),
      },
    );
  const cells = { path: [], bead: 0, array: "cells" };
  const entries = (root: ReturnType<typeof createState>["root"]) =>
    (root[0]!.slots.cells as SlotArrayItem[][]).map((row) =>
      row.map((cell) => cell.entry!.map(charOf).join("")),
    );

  test.each<[string, number, number, string[][]]>([
    [
      "grows with empty cells",
      3,
      3,
      [
        ["00", "01", ""],
        ["10", "11", ""],
        ["", "", ""],
      ],
    ],
    ["shrinks through cells that hold something", 1, 2, [["00", "01"]]],
    ["keeps at least one row and column", 0, -2, [["00"]]],
  ])("%s", (_, rows, cols, expected) => {
    const resized = resizeGrid(
      createState([matrixOf(2, 2)]),
      cells,
      { rows, cols },
      config,
    );
    expect(entries(resized!.root)).toEqual(expected);
  });

  test("takes no action at the same size", () => {
    expect(
      resizeGrid(
        createState([matrixOf(2, 2)]),
        cells,
        { rows: 2, cols: 2 },
        config,
      ),
    ).toBeUndefined();
  });

  test.each<[string, Position, Position]>([
    [
      "a caret in a kept cell stays",
      at(1, inCell(0, "cells", 0, 0, "entry")),
      at(1, inCell(0, "cells", 0, 0, "entry")),
    ],
    [
      "a caret in a removed cell goes to the nearest kept cell's end",
      at(0, inCell(0, "cells", 1, 1, "entry")),
      at(2, inCell(0, "cells", 0, 0, "entry")),
    ],
    ["a caret beside the matrix stays", at(1), at(1)],
  ])("%s", (_, before, after) => {
    const state = {
      ...createState([matrixOf(2, 2)]),
      selection: select(before, before),
    };
    const resized = resizeGrid(state, cells, { rows: 1, cols: 1 }, config);
    expect(resized!.selection).toEqual(select(after, after));
  });
});
