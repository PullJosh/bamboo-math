import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { bracketed, joined } from "../write-shared.js";

/**
 * A tuple in its brackets, parentheses by default. Curly ones are written
 * as parentheses, since braces would read back as a set.
 */
export const tupleWriter: StructsWriter = {
  write(node, w) {
    if (node.kind !== "tuple") return undefined;
    const brackets = node.style?.brackets ?? "round";
    if (brackets === "none") return undefined;
    const elements = node.elements.map((e) => w.inline(e, bindingPowers.sum));
    return bracketed(joined(elements, ","), brackets);
  },
};
