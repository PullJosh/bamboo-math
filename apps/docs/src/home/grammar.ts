import { defaultGrammar, resolveGrammar } from "@bamboo-math/strands";

/** The grammar an input parses with when it's given none. */
export const grammar = resolveGrammar([defaultGrammar()]);
