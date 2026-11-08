import { defineKeyHandler } from "../../key-handler.js";
import { editingSection } from "../../shortcuts.js";

/**
 * Enter or `;` in a slot of a column slot array adds an item after the
 * current one, such as a case of a piecewise function or an equation of a
 * system, and in a grid adds a row, such as a matrix row.
 */
export const addRow = defineKeyHandler({
  help: { name: "New row", section: editingSection },
  keys: ["Enter", ";"],
  handle: (_press, tx) => {
    const { path } = tx.state.selection.head;
    const inGrid = path.length > 0 && "row" in path.at(-1)!;
    tx.addSlotArrayItem(path, inGrid ? "row" : "item");
  },
});

/** `,` in a cell of a grid, such as a matrix, adds a column after it. */
export const addColumn = defineKeyHandler({
  help: { name: "New column", section: editingSection },
  keys: ",",
  handle: (_press, tx) => {
    tx.addSlotArrayItem(tx.state.selection.head.path, "col");
  },
});

/** The key handlers that grow slot arrays. */
export const slotArrayKeyHandlers = [addRow, addColumn];
