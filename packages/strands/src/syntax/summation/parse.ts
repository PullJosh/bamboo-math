import { defineLeafParselet } from "@bamboo-math/parse";
import { product, summation, symbol } from "@bamboo-math/structs";
import { product as productBead, sum } from "../../bead-types.js";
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
 * A parselet for a big operator over an index: a `type` bead, with the
 * product after it, read as the node `build` makes.
 */
const overIndex = (
  type: typeof sum | typeof productBead,
  build: typeof summation | typeof product,
): StructsParselet =>
  defineLeafParselet({
    parse(reader) {
      const taken = reader.consume(isBead(type));
      if (taken === undefined) return undefined;
      const { upper, lower } = taken.slots;
      if (upper === null || lower === null)
        return reader.decline("unsupported");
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
      return build(body, variable, from, to);
    },
  });

/**
 * Reads a sum bead, with the product after it, as a sum in sigma notation,
 * as `sumsGrammar` describes.
 */
export const summationParselet = overIndex(sum, summation);

/** Reads a product bead as a product over an index, as a sum is read. */
export const productParselet = overIndex(productBead, product);
