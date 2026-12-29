import { bead } from "../../bead-type.js";
import { product, sum } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { negativeBindingPower } from "../write-shared.js";

/** A writer for `kind` nodes, sums or products over an index, as `type` beads. */
const overIndex = (
  kind: "summation" | "product",
  type: typeof sum | typeof product,
): StructsWriter => ({
  bindingPower: bindingPowers.product,
  write(node, w) {
    if (node.kind !== kind) return undefined;
    const lower = [
      ...w.slot(node.variable),
      ...chars("="),
      ...w.inline(node.bounds.lower, bindingPowers.relation + 1),
    ];
    return [
      bead(type, {}, { lower, upper: w.slot(node.bounds.upper) }),
      ...w.inline(node.body, negativeBindingPower),
    ];
  },
});

/**
 * A sum in sigma notation as a sum bead, with `n=1` below the sign and the
 * last value above it, then its summand: `∑_{n=1}^5 n²`. It reads on over a
 * product after it, so a summand that's a sum is bracketed, as is a power of
 * the whole. The product writer brackets one with a factor after it.
 */
export const summationWriter = overIndex("summation", sum);

/** A product over an index, written as a sum is: `∏_{n=1}^5 n²`. */
export const productWriter = overIndex("product", product);
