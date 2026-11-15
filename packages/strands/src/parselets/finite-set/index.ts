import { defineLeafParselet } from "@math-libraries/parse";
import { finiteSet } from "@math-libraries/structs";
import { isBareTuple, isChar, type StructsParselet } from "../shared.js";

/**
 * Braces are a finite set: `{}` is the empty set, `{x}` a set of one element
 * and `{1, 2}` a set of two. Its elements are a comma list, so a tuple as an
 * element takes brackets of its own, as in `{(1, 2)}`. It's tried before the
 * bracket parselet, which takes anything else, such as a brace without its
 * partner. Remove it and braces are curly grouping.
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
