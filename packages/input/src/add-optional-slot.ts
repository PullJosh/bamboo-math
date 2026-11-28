import type { NavigationConfig } from "./config.js";
import { caretAt, setSlot, updateBead } from "./edit.js";
import { type PathStep } from "@math-libraries/strands";
import { findSlotNode, locateSlot, slotStrand } from "./strand-helpers.js";
import { beadType } from "./nav-tree.js";
import type { Snapshot } from "./state.js";

/**
 * AI-GENERATED DESCRIPTION: Adds an empty optional slot to a bead and puts the
 * caret in it.
 *
 * `slotPath` is the path to the bead's strand followed by one step that names
 * the bead and the slot. If the slot is already there, its contents stay and
 * the caret moves to its end. Returns `undefined` when the bead's layout has
 * no optional slot at that address.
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
