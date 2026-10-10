import { defineKeyHandler } from "../key-handler.js";
import {
  locateSlot,
  sameAddress,
  strandAt,
  type PathStep,
} from "../position.js";
import { rangeOf } from "../range.js";
import { inSameItem } from "../slot-arrays.js";
import { presentSlots, type PresentSlot } from "../structure-edits.js";

/**
 * Backspace, or Delete, which mirrors it in the forward direction. See the
 * `backspaceAndDelete` editing option for what each mode does.
 */
function deleteKey(key: "Backspace" | "Delete") {
  const forward = key === "Delete";
  return defineKeyHandler({
    keys: key,
    handle: (_press, state, { config, edit }) => {
      const range = rangeOf(state.root, state.selection, config);
      if (range.kind === "slots" || range.start !== range.end) {
        return edit.deleteRange(state, range);
      }
      const mode = config.options?.backspaceAndDelete ?? "move";
      const direction = forward ? "forward" : "backward";
      const { path, gap } = state.selection.head;
      const strand = strandAt(state.root, path);
      /** Deletes the bead at `index` in the strand at `beadPath`. */
      const deleteBead = (beadPath: PathStep[], index: number) =>
        edit.deleteRange(state, {
          kind: "strand",
          path: beadPath,
          start: index,
          end: index + 1,
          direction: "ltr",
        });
      /** A caret at the near end of a slot of the bead at `index`. */
      const enter = (beadPath: PathStep[], index: number, slot: PresentSlot) =>
        edit.caretAt({
          path: [...beadPath, { bead: index, ...slot.address } as PathStep],
          gap: forward ? 0 : slot.strand.length,
        });

      // Beside a bead.
      const index = forward ? gap : gap - 1;
      const beside = strand[index];
      if (beside) {
        const slots = presentSlots(beside, config);
        if (mode === "delete" || slots.every((s) => s.strand.length === 0)) {
          return deleteBead(path, index);
        }
        const slot = forward ? slots[0]! : slots.at(-1)!;
        return { ...state, selection: enter(path, index, slot) };
      }

      // At the edge of a slot.
      const location = locateSlot(state.root, path);
      if (!location) return undefined;
      const { path: outer, index: at, bead, address } = location;
      const slots = presentSlots(bead, config);
      // A bead whose slots are all empty goes, rather than one slot at a
      // time.
      if (slots.every((s) => s.strand.length === 0)) {
        return deleteBead(outer, at);
      }
      if (strand.length === 0) {
        const removed = edit.removeOptionalSlot(state, path, direction, config);
        if (removed) return removed;
      }
      for (const removal of ["item", "row", "col"] as const) {
        const item = slots.filter((s) =>
          inSameItem(address, s.address, removal),
        );
        if (item.length === 0 || item.some((s) => s.strand.length > 0)) {
          continue;
        }
        const removed = edit.removeSlotArrayItem(
          state,
          path,
          removal,
          direction,
          config,
        );
        if (removed) return removed;
      }
      if (mode === "delete") return edit.unwrap(state, outer, at, config);
      const current = slots.findIndex((s) => sameAddress(s.address, address));
      const next = slots[forward ? current + 1 : current - 1];
      if (!next) {
        const outside = forward ? at + 1 : at;
        return {
          ...state,
          selection: edit.caretAt({ path: outer, gap: outside }),
        };
      }
      return { ...state, selection: enter(outer, at, next) };
    },
  });
}

export const backspace = deleteKey("Backspace");
export const forwardDelete = deleteKey("Delete");

/** Backspace and Delete. */
export const deleteKeyHandlers = [backspace, forwardDelete];
