import type { NavigationConfig } from "./config.js";
import { updateStrand } from "./edit.js";
import type { LayoutNode, SlotNode } from "./layout.js";
import { beadType } from "./nav-tree.js";
import { strandAt, type PathStep } from "./position.js";
import type { InputState } from "./state.js";

/**
 * Adds an optional slot to a bead, empty, and puts the caret in it. The slot
 * is the one `slotPath` leads to: the path to the bead's strand, then a step
 * naming the bead and the slot. If the slot is already present, the caret goes
 * to the end of it instead. Returns `undefined` if the bead's layout has no
 * optional slot of that name outside a slot array.
 */
export function addOptionalSlot(
  state: InputState,
  slotPath: readonly PathStep[],
  config: NavigationConfig,
): InputState | undefined {
  const step = slotPath.at(-1);
  if (!step || "array" in step) return undefined;
  const beadPath = slotPath.slice(0, -1);
  const target = strandAt(state.root, beadPath)[step.bead];
  if (!target) return undefined;
  const node = findSlotNode(beadType(target, config).layout, step.slot);
  if (!node?.optional) return undefined;

  const present = target.slots[step.slot] as readonly unknown[] | null;
  const root = present
    ? state.root
    : updateStrand(state.root, beadPath, (strand) =>
        strand.map((b, i) =>
          i === step.bead
            ? { ...b, slots: { ...b.slots, [step.slot]: [] } }
            : b,
        ),
      );
  const position = { path: [...slotPath], gap: present?.length ?? 0 };
  return {
    ...state,
    root,
    selection: { anchor: position, head: { ...position, path: [...slotPath] } },
  };
}

/** The slot with the given name in a layout, outside its slot arrays. */
function findSlotNode(node: LayoutNode, name: string): SlotNode | undefined {
  switch (node.kind) {
    case "slot":
      return node.name === name ? node : undefined;
    case "row":
    case "col":
      for (const child of node.children) {
        const found = findSlotNode(child, name);
        if (found) return found;
      }
      return undefined;
    default:
      return undefined;
  }
}
