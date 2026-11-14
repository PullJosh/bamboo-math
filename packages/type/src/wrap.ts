import { caretAt, updateStrand } from "./edit.js";
import type { StrandRange } from "./range.js";
import type { Snapshot } from "./state.js";
import type { Bead } from "@math-libraries/strands";

/**
 * Wraps the beads a strand range covers in a new bead: they become the
 * contents of `wrapper`'s slot `slot`, and `wrapper` takes their place. The
 * selection becomes a caret at the end of the slot `caretIn`, which defaults
 * to `slot`. Both must be single slots of `wrapper`, not slot arrays.
 */
export function wrap<S extends Snapshot>(
  state: S,
  range: StrandRange,
  wrapper: Bead,
  slot: string,
  caretIn: string = slot,
): S {
  for (const name of [slot, caretIn]) {
    if (!Array.isArray(wrapper.slots[name])) {
      throw new Error(`A ${wrapper.type} bead has no slot named "${name}".`);
    }
  }
  let wrapped: Bead | undefined;
  const root = updateStrand(state.root, range.path, (strand) => {
    wrapped = {
      ...wrapper,
      slots: {
        ...wrapper.slots,
        [slot]: strand.slice(range.start, range.end),
      },
    };
    return [
      ...strand.slice(0, range.start),
      wrapped,
      ...strand.slice(range.end),
    ];
  });
  const gap = (wrapped!.slots[caretIn] as Bead[]).length;
  const path = [...range.path, { bead: range.start, slot: caretIn }];
  return { ...state, root, selection: caretAt({ path, gap }) };
}
