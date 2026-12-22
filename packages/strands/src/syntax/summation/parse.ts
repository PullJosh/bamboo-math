import { defineLeafParselet } from "@bamboo-math/parse";
import { summation, symbol } from "@bamboo-math/structs";
import { sum } from "../../bead-types.js";
import { withBound } from "../bound-names.js";
import {
  bindingPowers,
  charOf,
  isBead,
  isLetter,
  parseSlot,
  type StructsParselet,
} from "../shared.js";

/**
 * Reads a sum bead, with the product after it, as a sum in sigma notation,
 * as `sumsGrammar` describes.
 */
export const summationParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const taken = reader.consume(isBead(sum));
    if (taken === undefined) return undefined;
    const { upper, lower } = taken.slots;
    if (upper === null || lower === null) return reader.decline("unsupported");
    const readStart = () => parseSlot(reader, taken, { slot: "lower" });
    // A letter before the `=` is the index, so it's bound as it's read too:
    // `i` would be the imaginary unit otherwise. Its first value is read with
    // it, so the same letter there is a symbol as well.
    const [letter, equals] = lower;
    const start =
      letter !== undefined && isLetter(letter) && charOf(equals) === "="
        ? withBound(reader, symbol(charOf(letter)!), readStart)
        : readStart();
    if (start === undefined) return undefined;
    if (start.kind !== "relation" || start.operators.join() !== "eq") {
      return reader.decline("unsupported");
    }
    const [variable, from] = start.operands;
    if (variable?.kind !== "symbol" || from === undefined) {
      return reader.decline("unsupported");
    }
    const to = parseSlot(reader, taken, { slot: "upper" });
    if (to === undefined) return undefined;
    const body = withBound(reader, variable, () =>
      reader.parseRight({ bindingPower: bindingPowers.sum }),
    );
    if (body === undefined) return reader.decline("missingOperand");
    return summation(body, variable, from, to);
  },
});
