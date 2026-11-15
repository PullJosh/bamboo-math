import {
  commaParselet,
  dotParselet,
  factorialParselet,
  implicitProductParselet,
  minusParselet,
  missingLeftOperandParselet,
  obelusParselet,
  plusMinusParselet,
  plusParselet,
  relationParselet,
  timesParselet,
  unaryMinusParselet,
  unaryPlusMinusParselet,
} from "@math-libraries/strands";
import { definePlugin } from "../../plugin.js";

// The `operators` plugin (ADR 0029), made with the same public exports plugin
// authors use.

/**
 * Operators: prefix, infix and postfix, and operands side by side as an
 * implicit product (a catch-all, tried after every other parselet).
 */
export const operators = definePlugin("operators", () => ({
  parselets: [
    missingLeftOperandParselet,
    unaryMinusParselet,
    unaryPlusMinusParselet,
    plusParselet,
    minusParselet,
    plusMinusParselet,
    timesParselet,
    dotParselet,
    obelusParselet,
    relationParselet,
    commaParselet,
    factorialParselet,
    { ...implicitProductParselet, fallback: true },
  ],
}));
