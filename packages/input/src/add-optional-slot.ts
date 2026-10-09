import type { NavigationConfig } from "./config.js";
import { caretAt, setSlot, updateBead } from "./edit.js";
import { findSlotNode } from "./layout.js";
import { beadType } from "./nav-tree.js";
import { locateSlot, slotStrand, type PathStep } from "./position.js";
import type { Snapshot } from "./state.js";

/**
 * Adds an optional slot to a bead, empty, and puts the caret in it. The slot
 * is the one `slotPath` leads to: the path to the bead's strand, then a step
 * naming the bead and the slot. If the slot is already present, the caret goes
 * to the end of it instead. Returns `undefined` if the bead's layout has no
 * optional slot there.
 */
export function addOptionalSlot<S extends Snapshot>(
  state: S,
  slotPath: readonly PathStep[],
  config: NavigationConfig,
): S | undefined {
  const slot = locateSlot(state.root, slotPath);
  if (!slot) return undefined;
  const { path, index, bead, address } = slot;
  const node = findSlotNode(beadType(bead, config).layout, address);
  if (!node?.optional) return undefined;
  const present = slotStrand(bead, address);
  const root = present
    ? state.root
    : updateBead(state.root, path, index, (b) => setSlot(b, address, []));
  const gap = present?.length ?? 0;
  return { ...state, root, selection: caretAt({ path: [...slotPath], gap }) };
}
