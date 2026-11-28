import { caretAt } from "../../edit.js";
import { defineKeyHandler } from "../../key-handler.js";
import { strandAt, type PathStep } from "@math-libraries/strands";
import { locateSlot, sameAddress } from "../../strand-helpers.js";
import { rangeOf } from "../../range.js";
import { inSameItem } from "../../slot-arrays.js";
import { presentSlots, type PresentSlot } from "../../structure-edits.js";

/**
 * Backspace, or Delete, which mirrors it in the forward direction. See the
 * `backspaceAndDelete` user preference for what each mode does.
 */
function deleteKey(key: "Backspace" | "Delete") {
  const forward = key === "Delete";
  return defineKeyHandler({
    keys: key,
    handle: (_press, tx) => {
      const { state, config } = tx;
      const range = rangeOf(state.root, state.selection, config);
      if (range.kind === "slots" || range.start !== range.end) {
        tx.delete(range);
        return;
      }
      const mode = tx.preferences.get("backspaceAndDelete");
      const direction = forward ? "forward" : "backward";
      const { path, gap } = state.selection.head;
      const strand = strandAt(state.root, path);
      /** Deletes the bead at `index` in the strand at `beadPath`. */
      const deleteBead = (beadPath: PathStep[], index: number) =>
        tx.delete({
          kind: "strand",
          path: beadPath,
          start: index,
          end: index + 1,
          direction: "ltr",
        });
      /** Puts a caret at the near end of a slot of the bead at `index`. */
      const enter = (beadPath: PathStep[], index: number, slot: PresentSlot) =>
        tx.select(
          caretAt({
            path: [...beadPath, { bead: index, ...slot.address } as PathStep],
            gap: forward ? 0 : slot.strand.length,
          }),
        );

      // Beside a bead.
      const index = forward ? gap : gap - 1;
      const beside = strand[index];
      if (beside) {
        const slots = presentSlots(beside, config);
        if (mode === "delete" || slots.every((s) => s.strand.length === 0)) {
          deleteBead(path, index);
          return;
        }
        enter(path, index, forward ? slots[0]! : slots.at(-1)!);
        return;
      }

      // At the edge of a slot.
      const location = locateSlot(state.root, path);
      // At the input's edge, it moves nowhere, as Left or Right would, so
      // that "start" or "end" is said.
      if (!location) {
        tx.move(forward ? "ArrowRight" : "ArrowLeft");
        return;
      }
      const { path: outer, index: at, bead, address } = location;
      const slots = presentSlots(bead, config);
      // A bead whose slots are all empty goes, rather than one slot at a
      // time.
      if (slots.every((s) => s.strand.length === 0)) {
        deleteBead(outer, at);
        return;
      }
      if (strand.length === 0 && tx.removeOptionalSlot(path, direction)) {
        return;
      }
      for (const removal of ["item", "row", "col"] as const) {
        const item = slots.filter((s) =>
          inSameItem(address, s.address, removal),
        );
        if (item.length === 0 || item.some((s) => s.strand.length > 0)) {
          continue;
        }
        if (tx.removeSlotArrayItem(path, removal, direction)) return;
      }
      if (mode === "delete") {
        tx.unwrap(outer, at);
        return;
      }
      const current = slots.findIndex((s) => sameAddress(s.address, address));
      const next = slots[forward ? current + 1 : current - 1];
      if (!next) {
        const outside = forward ? at + 1 : at;
        tx.select(caretAt({ path: outer, gap: outside }));
        return;
      }
      enter(outer, at, next);
    },
  });
}

/**
 * AI-GENERATED DESCRIPTION: The key handler for Backspace, which deletes the
 * selected range, or what's before the caret.
 *
 * Beside a bead or at the edge of a slot, what it does is the user's
 * `backspaceAndDelete` preference. With `"move"`, the default, it moves the
 * caret into the bead's last slot, to the slot before, or out of the bead.
 * With `"delete"`, it deletes the bead before the caret, and from the start
 * of a slot it unwraps the bead, keeping its slots' contents. Either way, it
 * deletes a bead whose slots are all empty, and removes an empty optional
 * slot or slot array item. At the start of the input it deletes nothing, and
 * the announcement says so.
 */
export const backspace = deleteKey("Backspace");
/**
 * AI-GENERATED DESCRIPTION: The key handler for Delete, the mirror of
 * {@link backspace}: it acts on what's after the caret, and enters a bead at
 * its first slot.
 */
export const forwardDelete = deleteKey("Delete");

/**
 * AI-GENERATED DESCRIPTION: {@link backspace} and {@link forwardDelete}, in
 * that order.
 */
export const deleteKeyHandlers = [backspace, forwardDelete];
