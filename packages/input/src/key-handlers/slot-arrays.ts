import { defineKeyHandler } from "../key-handler.js";
import { addSlotArrayItem } from "../slot-arrays.js";

/**
 * Enter or `;` in a slot of a column slot array adds an item after the
 * current one, such as a case of a piecewise function or an equation of a
 * system, and in a grid adds a row, such as a matrix row.
 */
const addRow = defineKeyHandler({
  name: "slotArrays:addRow",
  keys: ["Enter", ";"],
  beadTypes: [],
  handle: (_press, state, { config }) => {
    const { path } = state.selection.head;
    const inGrid = path.length > 0 && "row" in path.at(-1)!;
    return addSlotArrayItem(state, path, inGrid ? "row" : "item", config);
  },
});

/** `,` in a cell of a grid, such as a matrix, adds a column after it. */
const addColumn = defineKeyHandler({
  name: "slotArrays:addColumn",
  keys: ",",
  beadTypes: [],
  handle: (_press, state, { config }) =>
    addSlotArrayItem(state, state.selection.head.path, "col", config),
});

/** The key handlers that grow slot arrays. */
export const slotArrayKeyHandlers = [addRow, addColumn];
