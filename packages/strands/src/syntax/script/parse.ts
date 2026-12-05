import { definePostfixParselet } from "@math-libraries/parse";
import { power, symbol } from "@math-libraries/structs";
import { subsup } from "../../bead-types.js";
import {
  bindingPowers,
  isBead,
  parseSlot,
  type StructsParselet,
} from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads a {@link subsup} bead after an operand.
 * A superscript makes a power. A subscript on a symbol becomes part of the
 * symbol, so `x₁²` is the power of the symbol x₁. A subscript on anything
 * else, including a symbol that already has one, is reported as
 * `unsupported`.
 */
export const scriptParselet: StructsParselet = definePostfixParselet({
  bindingPower: bindingPowers.script,
  parse(reader, left) {
    const taken = reader.consume(isBead(subsup));
    if (taken === undefined) return undefined;
    const { sub, sup } = taken.slots;
    let base = left;
    if (sub !== null) {
      if (
        left.kind !== "symbol" ||
        left.subscript !== undefined ||
        left.style?.grouped !== undefined
      ) {
        return reader.decline("unsupported");
      }
      const subscript = parseSlot(reader, taken, { slot: "sub" });
      if (subscript === undefined) return undefined;
      base = symbol(left.name, subscript);
      reader.giveRange(base);
    }
    if (sup === null) return sub === null ? undefined : base;
    const exponent = parseSlot(reader, taken, { slot: "sup" });
    return exponent && power(base, exponent);
  },
});
