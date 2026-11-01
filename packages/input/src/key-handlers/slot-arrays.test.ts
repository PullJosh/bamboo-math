import { describe, expect, test } from "vitest";
import {
  addSlotArrayItem,
  bead,
  row,
  defaultBeadTypes,
  defaultKeyHandlers,
  defineInputConfig,
  colArray,
  defineBeadType,
  fraction,
  grid,
  handleKeyPress,
  matrix,
  slot,
  slotArrayKeyHandlers,
  piecewise,
  system,
  type InputConfig,
  type InputState,
} from "../index.js";
import { caret, chars, inCell, inItem, inSlot } from "../fixtures/index.js";

const config = defineInputConfig({
  beadTypes: defaultBeadTypes,
  keyHandlers: defaultKeyHandlers,
  shorthands: [],
});

const noHistory = { undo: [], redo: [] };

describe("growing slot arrays", () => {
  test("puts the caret in the first slot of the new item in reading order", () => {
    const rightToLeft = defineBeadType({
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
      beadTypes: [...defaultBeadTypes, rightToLeft],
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
    const twoLines = defineBeadType({
      name: "twoLines",
      layout: colArray("lines", slot("line"), { max: 2 }),
    });
    const smallMatrix = defineBeadType({
      name: "smallMatrix",
      layout: grid("cells", slot("entry"), { maxRows: 1, maxCols: 1 }),
    });
    const limited: InputConfig = {
      ...config,
      beadTypes: [...defaultBeadTypes, twoLines, smallMatrix],
    };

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
        expectLeftAlone(state, key, config);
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
        expectLeftAlone(state, key, config);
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
      expectLeftAlone(inSystem, ",", config);
      expectLeftAlone(inPiecewise, ",", config);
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
  inputConfig: InputConfig,
): void {
  const without: InputConfig = {
    ...inputConfig,
    keyHandlers: inputConfig.keyHandlers.filter(
      (h) => !slotArrayKeyHandlers.includes(h),
    ),
  };
  expect(
    handleKeyPress(state, { key }, inputConfig, { platform: "other" }),
    key,
  ).toEqual(handleKeyPress(state, { key }, without, { platform: "other" }));
}

function matrixOf(rows: string[][]) {
  return bead(
    matrix,
    {},
    { cells: rows.map((r) => r.map((text) => ({ entry: chars(text) }))) },
  );
}
