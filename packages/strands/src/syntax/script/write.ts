import { bead } from "../../bead-type.js";
import { subsup } from "../../bead-types.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { atomBindingPower } from "../write-shared.js";

/**
 * A power, its exponent a superscript. A power written on a function's
 * name, as in sin²(x), is the names' to write.
 */
export const powerWriter: StructsWriter = {
  bindingPower: bindingPowers.script,
  write(node, w) {
    if (node.kind !== "apply" || node.operator !== "power") return undefined;
    const [base, exponent] = node.args;
    if (node.style?.onFunction && base?.kind === "call") return undefined;
    return [
      ...w.inline(base!, atomBindingPower),
      bead(subsup, {}, { sup: w.slot(exponent!) }),
    ];
  },
};
