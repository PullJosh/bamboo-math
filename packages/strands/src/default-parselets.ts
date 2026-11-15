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
import { defaultNameParselet } from "./name-parselets.js";
import {
  absoluteValueParselet,
  defaultBracketParselet,
  finiteSetParselet,
  leadingClosingBracketParselet,
  unmatchedClosingBracketParselet,
} from "./bracket-parselets.js";
import {
  factorialParselet,
  implicitProductParselet,
  infixOperatorParselets,
  missingLeftOperandParselet,
  unaryMinusParselet,
  unaryPlusMinusParselet,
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
  finiteSetParselet,
  defaultBracketParselet,
  absoluteValueParselet,
  defaultNameParselet,
  unsupportedBeadParselet,
  leadingClosingBracketParselet,
  missingLeftOperandParselet,
  unaryMinusParselet,
  unaryPlusMinusParselet,
  ...infixOperatorParselets,
  unmatchedClosingBracketParselet,
  scriptParselet,
  factorialParselet,
  mixedNumberParselet,
  implicitProductParselet,
];
