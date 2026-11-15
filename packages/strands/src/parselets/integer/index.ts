import { defineLeafParselet } from "@math-libraries/parse";
import { integer } from "@math-libraries/structs";
import { consumeDigits, type StructsParselet } from "../shared.js";

/** A run of digits is an integer. */
export const integerParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const digits = consumeDigits(reader);
    return digits === "" ? undefined : integer(digits);
  },
});
