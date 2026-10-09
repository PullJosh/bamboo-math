import { caretAt, deleteRange } from "../edit.js";
import { defineKeyHandler } from "../key-handler.js";
import { sameAddress, strandAt, type PathStep } from "../position.js";
import { rangeOf } from "../range.js";
import type { InputState } from "../state.js";
import {
  presentSlots,
  removeOptionalSlot,
  unwrap,
} from "../structure-edits.js";
import { subsup } from "../bead-types.js";
import { inSameItem, removeSlotArrayItem } from "../slot-arrays.js";

/** Deletes the bead at `index` in the strand at `path`. */
function deleteBead(
  state: InputState,
  path: PathStep[],
  index: number,
): InputState {
  return deleteRange(state, {
    kind: "strand",
    path,
    start: index,
    end: index + 1,
    direction: "ltr",
  });
}

/**
 * Backspace, or Delete, which mirrors it in the forward direction. See the
 * `backspaceAndDelete` editing option for what each mode does.
 */
function deleteKey(key: "Backspace" | "Delete") {
  const forward = key === "Delete";
  return defineKeyHandler({
    name: `delete:${key}`,
    keys: key,
    beadTypes: [],
    handle: (_press, state, { config }) => {
      const range = rangeOf(state.root, state.selection, config);
      if (range.kind === "slots" || range.start !== range.end) {
        return deleteRange(state, range);
      }
      const mode = config.options?.backspaceAndDelete ?? "move";
      const { path, gap } = state.selection.head;
      const strand = strandAt(state.root, path);

      // Beside a bead.
      const index = forward ? gap : gap - 1;
      const beside = strand[index];
      if (beside) {
        const slots = presentSlots(beside, config);
        if (mode === "delete" || slots.every((s) => s.strand!.length === 0)) {
          return deleteBead(state, path, index);
        }
        const slot = forward ? slots[0]! : slots.at(-1)!;
        const step = { bead: index, ...slot.address } as PathStep;
        return {
          ...state,
          selection: caretAt({
            path: [...path, step],
            gap: forward ? 0 : slot.strand!.length,
          }),
        };
      }

      // At the edge of a slot.
      const step = path.at(-1);
      if (!step) return undefined;
      const outer = path.slice(0, -1);
      const direction = forward ? "forward" : "backward";
      if (strand.length === 0) {
        const removed = removeOptionalSlot(state, path, direction, config);
        if (removed) {
          // A subsup with neither script left has nothing to show.
          const left = strandAt(removed.root, outer)[step.bead]!;
          const empty = presentSlots(left, config).length === 0;
          return empty && left.type === subsup.name
            ? deleteBead(removed, outer, step.bead)
            : removed;
        }
      }
      const bead = strandAt(state.root, outer)[step.bead]!;
      const slots = presentSlots(bead, config);
      const { bead: _bead, ...address } = step;
      for (const removal of ["item", "row", "col"] as const) {
        const item = slots.filter((s) =>
          inSameItem(address, s.address, removal),
        );
        if (item.length === 0 || item.some((s) => s.strand!.length > 0)) {
          continue;
        }
        const removed = removeSlotArrayItem(
          state,
          path,
          removal,
          direction,
          config,
        );
        if (removed) return removed;
      }
      if (slots.every((s) => s.strand!.length === 0)) {
        return deleteBead(state, outer, step.bead);
      }
      if (mode === "delete") return unwrap(state, outer, step.bead, config);
      const at = slots.findIndex((s) => sameAddress(s.address, address));
      const next = slots[forward ? at + 1 : at - 1];
      if (!next) {
        const outside = forward ? step.bead + 1 : step.bead;
        return { ...state, selection: caretAt({ path: outer, gap: outside }) };
      }
      return {
        ...state,
        selection: caretAt({
          path: [...outer, { bead: step.bead, ...next.address } as PathStep],
          gap: forward ? 0 : next.strand!.length,
        }),
      };
    },
  });
}

/** Backspace and Delete. */
export const deleteKeyHandlers = [deleteKey("Backspace"), deleteKey("Delete")];
