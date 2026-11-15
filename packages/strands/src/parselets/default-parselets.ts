import { absoluteValueParselet } from "./absolute-value/index.js";
import { defaultBracketParselet } from "./bracket/index.js";
import { decimalParselet } from "./decimal/index.js";
import { factorialParselet } from "./factorial/index.js";
import { finiteSetParselet } from "./finite-set/index.js";
import { fractionParselet } from "./fraction/index.js";
import { implicitProductParselet } from "./implicit-product/index.js";
import { infixOperatorParselets } from "./infix-operator/index.js";
import { integerParselet } from "./integer/index.js";
import { leadingClosingBracketParselet } from "./leading-closing-bracket/index.js";
import { matrixParselet } from "./matrix/index.js";
import { missingLeftOperandParselet } from "./missing-left-operand/index.js";
import { mixedNumberParselet } from "./mixed-number/index.js";
import { defaultNameParselet } from "./name/index.js";
import { radicalParselet } from "./radical/index.js";
import { scriptParselet } from "./script/index.js";
import type { StructsParselet } from "./shared.js";
import { systemParselet } from "./system/index.js";
import { unaryMinusParselet } from "./unary-minus/index.js";
import { unaryPlusMinusParselet } from "./unary-plus-minus/index.js";
import { unmatchedClosingBracketParselet } from "./unmatched-closing-bracket/index.js";
import { unsupportedBeadParselet } from "./unsupported-bead/index.js";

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
