import { bead } from "../../bead-type.js";
import { limit, subsup } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";

/**
 * A limit as a {@link limit} bead, with `x→a` in its lower slot, then its
 * body: `lim_{x→0} sin x/x`. A one-sided limit's side is a superscript on
 * its point, as in `x→0⁺`. Like `sin x`, it reads on over a product after
 * it, so a body that's a sum is bracketed, as is a power of the limit.
 *
 * No built-in parselet reads a limit bead yet, so what it writes reads back
 * as `unsupported`.
 */
export const limitWriter: StructsWriter = {
  bindingPower: bindingPowers.product,
  write(node, w) {
    if (node.kind !== "limit") return undefined;
    const side =
      node.side === undefined
        ? []
        : [bead(subsup, {}, { sup: chars(node.side === "left" ? "−" : "+") })];
    const lower = [
      ...w.slot(node.variable),
      ...chars("→"),
      ...w.slot(node.point),
      ...side,
    ];
    return [
      bead(limit, {}, { lower }),
      ...w.inline(node.body, bindingPowers.product),
    ];
  },
};
