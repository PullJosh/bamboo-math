import { definePostfixParselet } from "@math-libraries/parse";
import { power, symbol } from "@math-libraries/structs";
import { subsup } from "../../bead-types.js";
import {
  consumeBead,
  scriptBindingPower,
  type StructsParselet,
} from "../shared.js";

/**
 * A script bead after a symbol: a subscript becomes the symbol's subscript and
 * a superscript a power, and both together a power of the subscripted symbol.
 * A superscript after anything else is a power too, and a subscript after
 * anything else is `unsupported`.
 */
export const scriptParselet: StructsParselet = definePostfixParselet({
  bindingPower: scriptBindingPower,
  parse(reader, left) {
    const consumed = consumeBead(reader, subsup);
    if (consumed === undefined) return undefined;
    const { sub, sup } = consumed.bead.slots;
    let base = left;
    if (sub !== null) {
      if (
        left.kind !== "symbol" ||
        left.subscript !== undefined ||
        left.style?.grouped !== undefined
      ) {
        return reader.decline("unsupported");
      }
      const subscript = consumed.parseSlot({ slot: "sub" });
      if (subscript === undefined) return undefined;
      base = symbol(left.name, subscript);
      reader.giveRange(base);
    }
    if (sup === null) return sub === null ? undefined : base;
    const exponent = consumed.parseSlot({ slot: "sup" });
    return exponent && power(base, exponent);
  },
});
