import type { BeadSerializers } from "../bead-type.js";

export { bindersGrammar } from "./binders.js";
export { chars } from "../chars.js";

/**
 * AI-GENERATED DESCRIPTION: Bead serializers for bead types made in tests,
 * which write every bead as its bead type's name: `\text{name}` in LaTeX.
 * Use them where a test needs a bead type but doesn't care how it's
 * written.
 */
export const testSerializers = {
  plainText: ({ type }: { type: string }) => ({ text: type, closed: true }),
  latex: ({ type }: { type: string }) => `\\text{${type}}`,
} satisfies BeadSerializers;
