import { spellRational } from "@math-libraries/structs";
import { bead } from "../../bead-type.js";
import { fraction } from "../../bead-types.js";
import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { digitFraction, numberBindingPower } from "../write-shared.js";

/**
 * A quotient as a fraction bar, and a rational written as a fraction, as
 * `−½` or `(−1)/2` with its minus on the numerator. A quotient with an
 * obelus is the operators' to write. A slash isn't something the input
 * reads, so it's written as a fraction bar too.
 */
export const fractionWriter: StructsWriter = {
  bindingPower: numberBindingPower,
  write(node, w) {
    if (node.kind === "rational") {
      const spelling = spellRational(node);
      if (spelling.notation !== "fraction") return undefined;
      const { numerator, denominator } = spelling;
      return spelling.signOnNumerator
        ? [digitFraction(`−${numerator}`, denominator)]
        : [
            ...(spelling.negative ? chars("−") : []),
            digitFraction(numerator, denominator),
          ];
    }
    if (node.kind !== "apply" || node.operator !== "divide") return undefined;
    if (node.style?.notation === "obelus") return undefined;
    const [numerator, denominator] = node.args;
    return [
      bead(
        fraction,
        {},
        { numerator: w.slot(numerator!), denominator: w.slot(denominator!) },
      ),
    ];
  },
};
