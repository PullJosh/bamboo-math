import { defineKeyHandler } from "../key-handler.js";

/**
 * Enter or `;` in a slot of a column slot array adds an item after the
 * current one, such as a case of a piecewise function or an equation of a
 * system, and in a grid adds a row, such as a matrix row.
 */
export const addRow = defineKeyHandler({
  keys: ["Enter", ";"],
  handle: (_press, state, { config, edit }) => {
    const { path } = state.selection.head;
    const inGrid = path.length > 0 && "row" in path.at(-1)!;
    return edit.addSlotArrayItem(state, path, inGrid ? "row" : "item", config);
  },
});

/** `,` in a cell of a grid, such as a matrix, adds a column after it. */
export const addColumn = defineKeyHandler({
  keys: ",",
  handle: (_press, state, { config, edit }) =>
    edit.addSlotArrayItem(state, state.selection.head.path, "col", config),
});

/** The key handlers that grow slot arrays. */
export const slotArrayKeyHandlers = [addRow, addColumn];
