import { spellRational } from "@bamboo-math/structs";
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

/**
 * A rational written as a mixed number, as an improper fraction instead, as
 * `29/8` for 3⅝: for a grammar that reads `3⅝` as a product.
 */
export const improperFractionWriter: StructsWriter = {
  bindingPower: numberBindingPower,
  write(node) {
    if (node.kind !== "rational") return undefined;
    const spelling = spellRational(node);
    if (spelling.notation !== "mixed") return undefined;
    const { whole, numerator, denominator } = spelling;
    const improper = BigInt(whole) * BigInt(denominator) + BigInt(numerator);
    return [
      ...(spelling.negative ? chars("−") : []),
      digitFraction(String(improper), denominator),
    ];
  },
};
