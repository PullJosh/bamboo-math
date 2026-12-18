import { definePostfixParselet } from "@bamboo-math/parse";
import { factorial } from "@bamboo-math/structs";
import { bindingPowers, isChar, type StructsParselet } from "../shared.js";

/**
 * Reads `!` after an operand as its factorial. It
 * binds as tightly as a script, so `2n!` is 2·(n!) and `-3!` is −(3!).
 */
export const factorialParselet: StructsParselet = definePostfixParselet({
  bindingPower: bindingPowers.script,
  parse(reader, left) {
    if (reader.consume(isChar("!")) === undefined) return undefined;
    return factorial(left);
  },
});
