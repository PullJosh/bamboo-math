import { spellRational } from "@math-libraries/structs";
import { chars } from "../../chars.js";
import type { StructsWriter } from "../../write-strand.js";
import { digitFraction, numberBindingPower } from "../write-shared.js";

/** A rational written as a mixed number, as `3⅝`. */
export const mixedNumberWriter: StructsWriter = {
  bindingPower: numberBindingPower,
  write(node) {
    if (node.kind !== "rational") return undefined;
    const spelling = spellRational(node);
    if (spelling.notation !== "mixed") return undefined;
    return [
      ...(spelling.negative ? chars("−") : []),
      ...chars(spelling.whole),
      digitFraction(spelling.numerator, spelling.denominator),
    ];
  },
};
