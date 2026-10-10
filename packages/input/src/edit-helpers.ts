import { addOptionalSlot } from "./add-optional-slot.js";
import { pasteClipboard } from "./clipboard.js";
import { caretAt, deleteRange, insert, updateStrand } from "./edit.js";
import { moveSelection } from "./selection.js";
import { addSlotArrayItem, removeSlotArrayItem } from "./slot-arrays.js";
import { removeOptionalSlot, unwrap } from "./structure-edits.js";
import { wrap } from "./wrap.js";

/**
 * The exported edit helpers, which a key handler gets as `ctx.edit`: the same
 * functions the package exports, gathered so that a key handler can build
 * its edits from them without importing each.
 */
export const editHelpers = {
  insert,
  deleteRange,
  pasteClipboard,
  wrap,
  unwrap,
  addSlotArrayItem,
  removeSlotArrayItem,
  addOptionalSlot,
  removeOptionalSlot,
  moveSelection,
  caretAt,
  updateStrand,
};

/** The edit helpers a key handler gets as `ctx.edit`. */
export type EditHelpers = typeof editHelpers;
