import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { negativeBindingPower } from "../write-shared.js";

/** A unary `±`, which takes scripts but not products: `±2x` is (±2)x. */
export const plusMinusWriter: StructsWriter = {
  bindingPower: negativeBindingPower,
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "plusMinus")
      return undefined;
    return [...chars("±"), ...w.inline(node.args[0]!, bindingPowers.script)];
  },
};
