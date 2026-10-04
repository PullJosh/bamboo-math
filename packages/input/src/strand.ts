import type { SlotContents } from "./layout.js";

/** An ordered list of beads. */
export type Strand = Bead[];

/** An item in a strand. Plain, JSON-serializable data (see ADR 0001). */
export interface Bead {
  /** The name of this bead's bead type. */
  type: string;
  properties: Record<string, unknown>;
  /** Every slot and slot array declared by the bead type's layout, keyed by name. */
  slots: Record<string, SlotContents>;
}
