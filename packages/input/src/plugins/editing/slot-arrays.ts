import { defineKeyHandler } from "../../key-handler.js";
import { editingSection } from "../../shortcuts.js";

/**
 * AI-GENERATED DESCRIPTION: The key handler for Enter and `;`, which adds a
 * row after the one the caret is in.
 *
 * In a column slot array, such as the cases of a piecewise function or the
 * equations of a system, the new row is a new item. In a grid, such as a
 * matrix, it's a whole new row of cells. Outside a slot array the key press
 * is ignored, so a later key handler can take it. The help screen lists it as
 * "New row".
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

/**
 * AI-GENERATED DESCRIPTION: The key handler for `,` in a cell of a grid, such
 * as a matrix, which adds a column after the cell's column.
 *
 * Outside a grid the key press is ignored, so `,` is typed as a character.
 * The help screen lists it as "New column".
 */
export const addColumn = defineKeyHandler({
  help: { name: "New column", section: editingSection },
  keys: ",",
  handle: (_press, tx) => {
    tx.addSlotArrayItem(tx.state.selection.head.path, "col");
  },
});

/**
 * AI-GENERATED DESCRIPTION: {@link addRow} and {@link addColumn}, the key
 * handlers that grow slot arrays.
 */
export const slotArrayKeyHandlers = [addRow, addColumn];
