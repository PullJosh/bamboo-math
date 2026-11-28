import { testSerializers } from "@math-libraries/strands/fixtures";
import { describe, expect, test } from "vitest";
import {
  defaults,
  defineBead,
  definePlugin,
  h,
  handleKeyPress,
  resolvePlugins,
  type InputState,
} from "../../index.js";
import { addSlotArrayItem } from "../../slot-arrays.js";
import { type AnyBeadDefinition } from "../../plugin.js";
import {
  bead,
  row,
  colArray,
  defineBeadType,
  fraction,
  grid,
  matrix,
  slot,
  piecewise,
  system,
} from "@math-libraries/strands";
import { chunkKeyHandlers } from "./chunk.js";
import { clipboardKeyHandlers } from "./clipboard.js";
import { deleteKeyHandlers } from "./delete.js";
import { moveKeyHandlers } from "./move.js";
import { selectAll } from "./select-all.js";
import { undoKeyHandlers } from "./undo.js";
import { replace } from "../../compose.js";
import { chars } from "../../fixtures/index.js";
import { caret, inCell, inItem, inSlot } from "../../fixtures/scenarios.js";

const config = resolvePlugins([defaults()]);

const noHistory = { undo: [], redo: [] };

describe("growing slot arrays", () => {
  test("puts the caret in the first slot of the new item in reading order", () => {
    const rightToLeft = defineBeadType({
      serialize: testSerializers,
      name: "rightToLeft",
      layout: colArray(
        "lines",
        row({ readFrom: "right" }, slot("left"), slot("right")),
      ),
    });
    const state: InputState = {
      history: noHistory,
      root: [bead(rightToLeft, {}, { lines: [{}] })],
      selection: caret(0, inItem(0, "lines", 0, "right")),
    };
    const added = addSlotArrayItem(state, state.selection.head.path, "item", {
      beadTypes: [rightToLeft],
    });
    expect(added?.selection).toEqual(caret(0, inItem(0, "lines", 1, "right")));
  });

  test("Enter in a system adds an equation after the current one", () => {
    const state: InputState = {
      history: noHistory,
      root: [
        bead(
          system,
          {},
          { equations: [{ equation: chars("x") }, { equation: chars("y") }] },
        ),
      ],
      selection: caret(1, inItem(0, "equations", 0, "equation")),
    };
    expect(
      handleKeyPress(state, { key: "Enter" }, config, { platform: "other" })
        ?.state,
    ).toMatchObject({
      root: [
        bead(
          system,
          {},
          {
            equations: [
              { equation: chars("x") },
              { equation: [] },
              { equation: chars("y") },
            ],
          },
        ),
      ],
      selection: caret(0, inItem(0, "equations", 1, "equation")),
    });
  });

  test("; in a piecewise condition adds a case after the current one", () => {
    const state: InputState = {
      history: noHistory,
      root: [
        bead(
          piecewise,
          { separator: "," },
          { cases: [{ value: chars("1"), condition: chars("x") }] },
        ),
      ],
      selection: caret(1, inItem(0, "cases", 0, "condition")),
    };
    expect(
      handleKeyPress(state, { key: ";" }, config, { platform: "other" })?.state,
    ).toMatchObject({
      root: [
        bead(
          piecewise,
          { separator: "," },
          {
            cases: [
              { value: chars("1"), condition: chars("x") },
              { value: [], condition: [] },
            ],
          },
        ),
      ],
      selection: caret(0, inItem(0, "cases", 1, "value")),
    });
  });

  test("Enter in a matrix cell adds a row after the current one, with the caret at its start", () => {
    const state: InputState = {
      history: noHistory,
      root: [
        bead(
          matrix,
          {},
          {
            cells: [
              [{ entry: chars("a") }, { entry: chars("b") }],
              [{ entry: chars("c") }, { entry: chars("d") }],
            ],
          },
        ),
      ],
      selection: caret(1, inCell(0, "cells", 0, 1, "entry")),
    };
    expect(
      handleKeyPress(state, { key: "Enter" }, config, { platform: "other" })
        ?.state,
    ).toMatchObject({
      root: [
        bead(
          matrix,
          {},
          {
            cells: [
              [{ entry: chars("a") }, { entry: chars("b") }],
              [{ entry: [] }, { entry: [] }],
              [{ entry: chars("c") }, { entry: chars("d") }],
            ],
          },
        ),
      ],
      selection: caret(0, inCell(0, "cells", 1, 0, "entry")),
    });
  });

  test(", in a matrix cell adds a column after the current one, with the caret in the same row", () => {
    const state: InputState = {
      history: noHistory,
      root: [
        matrixOf([
          ["a", "b"],
          ["c", "d"],
        ]),
      ],
      selection: caret(1, inCell(0, "cells", 1, 0, "entry")),
    };
    expect(
      handleKeyPress(state, { key: "," }, config, { platform: "other" })?.state,
    ).toMatchObject({
      root: [
        matrixOf([
          ["a", "", "b"],
          ["c", "", "d"],
        ]),
      ],
      selection: caret(0, inCell(0, "cells", 1, 1, "entry")),
    });
  });

  test("Enter in a matrix nested inside a fraction adds a row", () => {
    const state: InputState = {
      history: noHistory,
      root: [
        ...chars("y"),
        bead(fraction, {}, { numerator: [matrixOf([["a"]])] }),
      ],
      selection: caret(
        1,
        inSlot(1, "numerator"),
        inCell(0, "cells", 0, 0, "entry"),
      ),
    };
    expect(
      handleKeyPress(state, { key: "Enter" }, config, { platform: "other" })
        ?.state,
    ).toMatchObject({
      root: [
        ...chars("y"),
        bead(fraction, {}, { numerator: [matrixOf([["a"], [""]])] }),
      ],
      selection: caret(
        0,
        inSlot(1, "numerator"),
        inCell(0, "cells", 1, 0, "entry"),
      ),
    });
  });

  describe("at an array's maximum, the press does nothing to the array", () => {
    const twoLines = defineBead({
      serialize: testSerializers,
      name: "twoLines",
      layout: colArray("lines", slot("line"), { max: 2 }),
      render: () => h("span"),
      read: {
        name: "two lines",
        slots: { line: { name: "line" } },
        arrays: { lines: { item: "line" } },
      },
    });
    const smallMatrix = defineBead({
      serialize: testSerializers,
      name: "smallMatrix",
      layout: grid("cells", slot("entry"), { maxRows: 1, maxCols: 1 }),
      render: () => h("span"),
      read: {
        name: "small matrix",
        slots: { entry: { name: "entry" } },
        arrays: { cells: { item: "cell" } },
      },
    });
    const limited = [twoLines, smallMatrix];

    test("a column slot array", () => {
      const state: InputState = {
        history: noHistory,
        root: [bead(twoLines, {}, { lines: [{}, {}] })],
        selection: caret(0, inItem(0, "lines", 1, "line")),
      };
      for (const key of ["Enter", ";"]) {
        expectLeftAlone(state, key, limited);
      }
    });

    test("a grid's rows and columns", () => {
      const state: InputState = {
        history: noHistory,
        root: [bead(smallMatrix)],
        selection: caret(0, inCell(0, "cells", 0, 0, "entry")),
      };
      for (const key of ["Enter", ";", ","]) {
        expectLeftAlone(state, key, limited);
      }
    });
  });

  describe("outside slot arrays, Enter, ; and , are left to other key handlers", () => {
    test("in the root strand", () => {
      const state: InputState = {
        root: chars("xy"),
        selection: caret(1),
        history: noHistory,
      };
      for (const key of ["Enter", ";", ","]) {
        expectLeftAlone(state, key);
      }
    });

    test("in a fraction inside a matrix cell", () => {
      const state: InputState = {
        history: noHistory,
        root: [bead(matrix, {}, { cells: [[{ entry: [bead(fraction)] }]] })],
        selection: caret(
          0,
          inCell(0, "cells", 0, 0, "entry"),
          inSlot(0, "numerator"),
        ),
      };
      for (const key of ["Enter", ";", ","]) {
        expectLeftAlone(state, key);
      }
    });

    test(", in a system or piecewise function", () => {
      const inSystem: InputState = {
        history: noHistory,
        root: [bead(system)],
        selection: caret(0, inItem(0, "equations", 0, "equation")),
      };
      const inPiecewise: InputState = {
        history: noHistory,
        root: [bead(piecewise, { separator: "," })],
        selection: caret(0, inItem(0, "cases", 0, "condition")),
      };
      expectLeftAlone(inSystem, ",");
      expectLeftAlone(inPiecewise, ",");
    });
  });
});

/**
 * Expects a press of `key` to go on to the other key handlers, as if the
 * slot array key handlers weren't there: Enter does nothing, and `;` and
 * `,` type themselves.
 */
function expectLeftAlone(
  state: InputState,
  key: string,
  beads: readonly AnyBeadDefinition[] = [],
): void {
  const extra = definePlugin("extra", () => ({ beads }));
  const withArrays = resolvePlugins([defaults(), extra()]);
  const without = resolvePlugins([
    defaults(),
    replace(editingWithoutSlotArrays()),
    extra(),
  ]);
  expect(
    handleKeyPress(state, { key }, withArrays, { platform: "other" }),
    key,
  ).toEqual(handleKeyPress(state, { key }, without, { platform: "other" }));
}

/** The `editing` plugin without the slot array key handlers. */
const editingWithoutSlotArrays = definePlugin("editing", () => ({
  keyHandlers: [
    ...moveKeyHandlers,
    ...chunkKeyHandlers,
    ...undoKeyHandlers,
    selectAll,
    ...clipboardKeyHandlers,
    ...deleteKeyHandlers,
  ],
}));

function matrixOf(rows: string[][]) {
  return bead(
    matrix,
    {},
    { cells: rows.map((r) => r.map((text) => ({ entry: chars(text) }))) },
  );
}
