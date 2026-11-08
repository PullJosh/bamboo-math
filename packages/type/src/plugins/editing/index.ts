import { chunkKeyHandlers } from "./chunk.js";
import { clipboardKeyHandlers } from "./clipboard.js";
import { deleteKeyHandlers } from "./delete.js";
import { moveKeyHandlers } from "./move.js";
import { selectAll } from "./select-all.js";
import { slotArrayKeyHandlers } from "./slot-arrays.js";
import { tabKeyHandler } from "./tab.js";
import { undoKeyHandlers } from "./undo.js";
import { definePlugin } from "../../plugin.js";

// The `editing` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its key handlers are building blocks, one
// file per concern beside this one.

/**
 * Editing: moving and selecting, by chunk too, deleting, undo and redo,
 * select all, the clipboard, Tab between slots, and adding items to slot
 * arrays.
 */
export const editing = definePlugin("editing", () => ({
  keyHandlers: [
    ...moveKeyHandlers,
    ...chunkKeyHandlers,
    ...undoKeyHandlers,
    selectAll,
    ...clipboardKeyHandlers,
    tabKeyHandler,
    ...slotArrayKeyHandlers,
    ...deleteKeyHandlers,
  ],
}));
