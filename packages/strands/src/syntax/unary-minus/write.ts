import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { negativeBindingPower } from "../write-shared.js";

/** A negation, as `−2x`. */
export const negateWriter: StructsWriter = {
  bindingPower: negativeBindingPower,
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "negate") return undefined;
    return [...chars("−"), ...w.inline(node.args[0]!, bindingPowers.product)];
  },
};
