import { defineLeafParselet } from "@math-libraries/parse";
import { root, sqrt } from "@math-libraries/structs";
import { radical } from "../../bead-types.js";
import { consumeBead, type StructsParselet } from "../shared.js";

/**
 * A radical bead with no index is a square root, and with an index a root of
 * that index.
 */
export const radicalParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, radical);
    if (consumed === undefined) return undefined;
    const radicand = consumed.parseSlot({ slot: "radicand" });
    if (radicand === undefined) return undefined;
    if (consumed.bead.slots.index === null) return sqrt(radicand);
    const index = consumed.parseSlot({ slot: "index" });
    return index && root(radicand, index);
  },
});
