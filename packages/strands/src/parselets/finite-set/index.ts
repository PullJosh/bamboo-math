import { defineLeafParselet } from "@math-libraries/parse";
import { finiteSet } from "@math-libraries/structs";
import { isBareTuple, isChar, type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads braces as a finite set: `{}` is the empty
 * set, `{x}` has one element and `{1, 2}` has two. The elements are a comma
 * list, so a tuple element needs its own brackets, as in `{(1, 2)}`.
 *
 * When the braces don't make a set, such as a `{` without its `}`, the
 * bracket parselet reads them instead. Without this parselet, braces group
 * like parentheses.
 */
export const finiteSetParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    if (reader.consume(isChar("{")) === undefined) return undefined;
    if (reader.consume(isChar("}")) !== undefined) return finiteSet();
    const inner = reader.parseRight();
    if (inner === undefined) return undefined;
    if (reader.consume(isChar("}")) === undefined) return undefined;
    return isBareTuple(inner) ? finiteSet(...inner.elements) : finiteSet(inner);
  },
});
