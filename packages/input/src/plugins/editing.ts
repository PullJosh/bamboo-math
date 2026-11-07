import { chunkKeyHandlers } from "../key-handlers/chunk.js";
import { clipboardKeyHandlers } from "../key-handlers/clipboard.js";
import { deleteKeyHandlers } from "../key-handlers/delete.js";
import { moveKeyHandlers } from "../key-handlers/move.js";
import { selectAll } from "../key-handlers/select-all.js";
import { slotArrayKeyHandlers } from "../key-handlers/slot-arrays.js";
import { tabKeyHandler } from "../key-handlers/tab.js";
import { undoKeyHandlers } from "../key-handlers/undo.js";
import { definePlugin } from "../plugin.js";

// The `editing` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its key handlers are building blocks in
// `key-handlers/`.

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
