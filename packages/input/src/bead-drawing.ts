import type { InputConfig } from "./config.js";
import type {
  LayoutNode,
  SlotAddress,
  SlotArrayItem,
  Bead,
} from "@bamboo-math/strands";
import { beadType } from "./nav-tree.js";
import type {
  ElementDescription,
  RenderedBead,
  SlotMarker,
  SlotShape,
} from "./renderer.js";
import { presentSlots } from "./structure-edits.js";
import { slotStrand } from "./strand-helpers.js";

// What turning a bead into a drawing takes, whatever it's drawn into: an
// input's elements (dom/draw.ts) or static math's HTML (static.ts). Both go
// through these, so a bead is drawn the same, and checked the same, in both
// (#246).

/** A key for a slot address, the same for addresses that name the same slot. */
export function addressKey(address: SlotAddress): string {
  if (!("array" in address)) return address.slot;
  const at = "item" in address ? address.item : `${address.row},${address.col}`;
  return `${address.array}[${at}].${address.slot}`;
}

/** What a bead's renderer is given: never what its slots hold. */
export function renderedBeadOf(bead: Bead, config: InputConfig): RenderedBead {
  const slots: Record<string, SlotShape> = {};
  const visit = (node: LayoutNode): void => {
    switch (node.kind) {
      case "slot":
        slots[node.name] = node.optional
          ? bead.slots[node.name] !== null
          : true;
        break;
      case "row":
      case "col":
        node.children.forEach(visit);
        break;
      case "rowArray":
      case "colArray":
        slots[node.name] = (bead.slots[node.name] as SlotArrayItem[]).length;
        break;
      case "grid": {
        const rows = bead.slots[node.name] as SlotArrayItem[][];
        slots[node.name] = { rows: rows.length, cols: rows[0]?.length ?? 0 };
        break;
      }
    }
  };
  visit(beadType(bead, config).layout);
  return {
    type: bead.type,
    properties: bead.properties as never,
    slots,
  };
}

/**
 * A bead's drawing, from its bead renderer, with what's needed to check
 * the slots it places as they're drawn.
 *
 * @throws If the renderer doesn't return one element.
 */
export function describeBead(
  bead: Bead,
  rendered: RenderedBead,
  config: InputConfig,
): BeadDescription {
  const description = beadType(bead, config).render(rendered);
  if (
    typeof description !== "object" ||
    description === null ||
    description.kind !== "element"
  ) {
    throw new Error(
      `The bead renderer for "${bead.type}" must return one element.`,
    );
  }
  const present = new Set(
    presentSlots(bead, config).map((s) => addressKey(s.address)),
  );
  return { bead, description, present, placed: new Set() };
}

/** A bead's drawing, and the slots it has and has placed so far. */
export interface BeadDescription {
  bead: Bead;
  description: ElementDescription;
  /** The keys of the slots the bead has. */
  present: Set<string>;
  /** The keys of the slots placed so far. */
  placed: Set<string>;
}

/**
 * Checks one slot marker as it's placed, and gives the key of the slot to
 * draw there, or `undefined` for an optional slot the bead leaves out,
 * which draws nothing.
 *
 * @throws If the slot is placed twice, isn't one the bead has, or is a
 * stack's baseline when the bead leaves it out.
 */
export function placeSlot(
  drawing: BeadDescription,
  marker: SlotMarker,
): string | undefined {
  const { bead, present, placed } = drawing;
  const key = addressKey(marker.address);
  if (placed.has(key)) {
    throw new Error(
      `The bead renderer for "${bead.type}" places the slot "${key}" twice.`,
    );
  }
  if (!present.has(key)) {
    if (slotStrand(bead, marker.address) === null) {
      // A stack can't take its baseline from a slot that isn't there.
      if (marker.attributes["data-baseline-part"]) {
        throw new Error(
          `The bead renderer for "${bead.type}" takes a stack's baseline from the slot "${key}", which this bead doesn't have.`,
        );
      }
      return undefined;
    }
    throw new Error(
      `The bead renderer for "${bead.type}" places a slot "${key}" that its beads don't have.`,
    );
  }
  placed.add(key);
  return key;
}

/**
 * Checks that a bead's drawing placed every slot the bead has.
 *
 * @throws If it left one out.
 */
export function checkSlotsPlaced(drawing: BeadDescription): void {
  for (const key of drawing.present) {
    if (!drawing.placed.has(key)) {
      throw new Error(
        `The bead renderer for "${drawing.bead.type}" doesn't place the slot "${key}".`,
      );
    }
  }
}
