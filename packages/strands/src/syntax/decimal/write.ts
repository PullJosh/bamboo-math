import { spellRational } from "@math-libraries/structs";
import { bead } from "../../bead-type.js";
import { subsup } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { bindingPowers } from "../shared.js";
import { numberBindingPower } from "../write-shared.js";

/**
 * A rational written in digits with a point, as its style records: a
 * decimal with its places, or a percent or scientific notation. No default
 * parselet reads a percent or scientific notation yet, so those read back
 * as other structs.
 */
export const decimalWriter: StructsWriter = {
  bindingPower: (node) =>
    node.kind === "rational" && spellRational(node).notation === "scientific"
      ? // 1.2×10³ is written as a product.
        Math.min(numberBindingPower(node), bindingPowers.product)
      : numberBindingPower(node),
  write(node) {
    if (node.kind !== "rational") return undefined;
    const spelling = spellRational(node);
    const sign = spelling.negative ? chars("−") : [];
    switch (spelling.notation) {
      case "decimal":
        return [...sign, ...chars(spelling.digits)];
      case "percent":
        return [...sign, ...chars(`${spelling.digits}%`)];
      case "scientific": {
        const { exponent } = spelling;
        const power = exponent < 0 ? `−${-exponent}` : String(exponent);
        return [
          ...sign,
          ...chars(`${spelling.mantissa}×10`),
          bead(subsup, {}, { sup: chars(power) }),
        ];
      }
      default:
        return undefined;
    }
  },
};
