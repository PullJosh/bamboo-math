import {
  absoluteValueParselet,
  defaultBracketParselet,
  defineBracketParselet,
  finiteSetParselet,
  leadingClosingBracketParselet,
  unmatchedClosingBracketParselet,
  type BracketParseletOptions,
} from "@math-libraries/strands";
import { definePlugin } from "../../plugin.js";

// The `brackets` plugin (ADR 0029), made with the same public exports plugin
// authors use.

/** What the `brackets` plugin takes. */
export type BracketsOptions = BracketParseletOptions;

/**
 * Brackets: groupings, tuples, intervals, finite sets and absolute values,
 * and brackets without their partner.
 */
export const brackets = definePlugin(
  "brackets",
  (options?: BracketsOptions) => ({
    parselets: [
      // Braces are finite sets, tried before other brackets.
      finiteSetParselet,
      options ? defineBracketParselet(options) : defaultBracketParselet,
      absoluteValueParselet,
      leadingClosingBracketParselet,
      unmatchedClosingBracketParselet,
    ],
  }),
);
