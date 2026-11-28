import { defineLeafParselet } from "@math-libraries/parse";
import { root, sqrt, withStyle, type Node } from "@math-libraries/structs";
import { radical } from "../../bead-types.js";
import { consumeBead, type StructsParselet } from "../shared.js";

/** Whether `node` is the number 2, however it's written. */
const isTwo = (node: Node) =>
  node.kind === "rational" &&
  node.numerator === "2" &&
  node.denominator === "1";

/**
 * AI-GENERATED DESCRIPTION: Reads a {@link radical} bead as a root. Without
 * an index it's a square root, whose index of 2 isn't shown. With an index
 * it's a root of that index, and an index of 2 written by the user is
 * marked to be shown.
 */
export const radicalParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, radical);
    if (consumed === undefined) return undefined;
    const radicand = consumed.parseSlot({ slot: "radicand" });
    if (radicand === undefined) return undefined;
    if (consumed.bead.slots.index === null) return sqrt(radicand);
    const index = consumed.parseSlot({ slot: "index" });
    if (index === undefined) return undefined;
    const built = root(radicand, index);
    return isTwo(index) ? withStyle(built, { showIndex: true }) : built;
  },
});
