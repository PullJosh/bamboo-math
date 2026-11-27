import { defaultGrammar } from "../default-grammar.js";
import { resolveGrammar } from "../grammar.js";

/**
 * The parselets of `defaultGrammar()`, in the order they're tried. For this
 * package's own tests: it isn't exported from the fixtures.
 */
export const defaultGrammarParselets = resolveGrammar([
  defaultGrammar(),
]).parselets;
