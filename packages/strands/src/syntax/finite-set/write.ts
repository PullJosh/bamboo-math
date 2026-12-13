import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { joined } from "../write-shared.js";

/**
 * A finite set in braces, its elements a comma list, as `{1,2}`. The empty
 * set is `{}`, even where its style records `∅`, which no parselet reads.
 */
export const finiteSetWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "finiteSet") return undefined;
    const elements = node.elements.map((e) => w.inline(e, bindingPowers.sum));
    return [...chars("{"), ...joined(elements, ","), ...chars("}")];
  },
};
