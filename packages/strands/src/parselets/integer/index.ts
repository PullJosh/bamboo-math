import { defineLeafParselet } from "@math-libraries/parse";
import { integer } from "@math-libraries/structs";
import { consumeDigits, type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads a run of digit chars as an integer, such
 * as `120`. A leading minus is read by {@link unaryMinusParselet}.
 */
export const integerParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const digits = consumeDigits(reader);
    return digits === "" ? undefined : integer(digits);
  },
});
