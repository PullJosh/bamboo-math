import { defaultGrammar } from "../default-grammar.js";
import { resolveGrammar } from "../grammar.js";
import { char } from "../bead-types.js";
import { bead } from "../bead-type.js";
import type { BeadSerializers } from "../bead-type.js";
import type { Bead } from "../strand.js";

export { bindersGrammar } from "./binders.js";

/**
 * Serializers for bead types made only for tests, which write every bead as
 * its bead type's name. Not for a bead type anyone copies.
 */
export const testSerializers = {
  plainText: ({ type }: { type: string }) => ({ text: type, closed: true }),
  latex: ({ type }: { type: string }) => `\\text{${type}}`,
} satisfies BeadSerializers;

/** One char bead for each character of the text. */
export function chars(text: string): Bead[] {
  return [...text].map((value) => bead(char, { value }));
}

/** The parselets of `defaultGrammar()`, in the order they're tried. */
export const defaultGrammarParselets = resolveGrammar([
  defaultGrammar(),
]).parselets;
