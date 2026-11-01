import {
  decimalParselet,
  integerParselet,
  mixedNumberParselet,
} from "./number-parselets.js";
import {
  fractionParselet,
  matrixParselet,
  radicalParselet,
  scriptParselet,
  systemParselet,
  unsupportedBeadParselet,
} from "./slot-parselets.js";
import { defaultLetterParselet, infinityParselet } from "./letter-parselets.js";
import {
  absoluteValueParselet,
  defaultBracketParselet,
  leadingClosingBracketParselet,
  unmatchedClosingBracketParselet,
} from "./bracket-parselets.js";
import {
  factorialParselet,
  implicitProductParselet,
  infixOperatorParselets,
  missingLeftOperandParselet,
  unaryMinusParselet,
} from "./operator-parselets.js";
import type { StructsParselet } from "./parselets.js";

/** The built-in parselets, in the order they're tried. */
export const defaultParselets: readonly StructsParselet[] = [
  decimalParselet,
  integerParselet,
  fractionParselet,
  radicalParselet,
  matrixParselet,
  systemParselet,
  defaultBracketParselet,
  absoluteValueParselet,
  defaultLetterParselet,
  infinityParselet,
  unsupportedBeadParselet,
  leadingClosingBracketParselet,
  missingLeftOperandParselet,
  unaryMinusParselet,
  ...infixOperatorParselets,
  unmatchedClosingBracketParselet,
  scriptParselet,
  factorialParselet,
  mixedNumberParselet,
  implicitProductParselet,
];
