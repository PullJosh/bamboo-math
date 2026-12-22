import { finiteSet } from "@bamboo-math/structs";
import { isBareTuple, type StructsParselet } from "../shared.js";
import { definePairParselet } from "../pair/parse.js";

/**
 * Reads braces as a finite set: `{}` is the empty
 * set, `{x}` has one element and `{1, 2}` has two. The elements are a comma
 * list, so a tuple element needs its own brackets, as in `{(1, 2)}`.
 *
 * When the braces don't make a set, such as a `{` without its `}`, the
 * bracket parselet reads them instead. Without this parselet, braces group
 * like parentheses.
 */
export const finiteSetParselet: StructsParselet = definePairParselet({
  open: "{",
  close: "}",
  empty: () => finiteSet(),
  build: (inner) =>
    isBareTuple(inner) ? finiteSet(...inner.elements) : finiteSet(inner),
});
