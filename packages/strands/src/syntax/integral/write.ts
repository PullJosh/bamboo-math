import { bead } from "../../bead-type.js";
import { integral } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";

/**
 * An integral as an integral sign, with its bounds in its slots, then its
 * integrand and its differential: `∫₀¹ x² + 1 dx`. The integrand runs up to
 * the differential across `+` and `−`, so it's bracketed only where it binds
 * looser than a sum, as a relation does. An integrand of 1 is left out, as
 * in `∫ dx`.
 */
export const integralWriter: StructsWriter = {
  // Like `sin x`, it reads on over what follows it up to its differential,
  // so a power of one is bracketed: `(∫ x dx)²`.
  bindingPower: bindingPowers.product,
  write(node, w) {
    if (node.kind !== "integral") return undefined;
    const sign = node.bounds
      ? bead(
          integral,
          {},
          {
            lower: w.slot(node.bounds.lower),
            upper: w.slot(node.bounds.upper),
          },
        )
      : bead(integral);
    const { body } = node;
    const unwritten =
      body.kind === "rational" &&
      body.numerator === "1" &&
      body.denominator === "1" &&
      body.style === undefined;
    return [
      sign,
      ...(unwritten ? [] : w.inline(body, bindingPowers.sum)),
      ...chars("d"),
      ...w.slot(node.variable),
    ];
  },
};
