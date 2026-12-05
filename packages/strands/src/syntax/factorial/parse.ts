import { definePostfixParselet } from "@math-libraries/parse";
import { factorial } from "@math-libraries/structs";
import { bindingPowers, isChar, type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads `!` after an operand as its factorial. It
 * binds as tightly as a script, so `2n!` is 2·(n!) and `-3!` is −(3!).
 */
export const factorialParselet: StructsParselet = definePostfixParselet({
  bindingPower: bindingPowers.script,
  parse(reader, left) {
    if (reader.consume(isChar("!")) === undefined) return undefined;
    return factorial(left);
  },
});
