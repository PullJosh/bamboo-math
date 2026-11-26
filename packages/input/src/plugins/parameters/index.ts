import { definePlugin } from "../../plugin.js";
import type { SemanticStyle } from "../../semantic-style.js";

// The `parameters` plugin (ADR 0035), a styler in `defaults()`: every symbol
// a binder binds is tagged with its index among the binder's bound symbols.
// The default stylesheet doesn't draw the tag: `parameter-colors.css`, in
// `dom/`, is a separate import that colors parameters by their index.

/**
 * Bound parameters: `data-math-param="<index>"` on every symbol bound by a
 * binder (a function definition, a lambda, a limit or a set-builder), both
 * where it's bound and where it's used, so in `f(x, y) = x² + y²` every `x`
 * is 0 and every `y` is 1. A free symbol, even one with a bound symbol's
 * name, isn't tagged.
 */
export const parameters = definePlugin("parameters", () => ({
  semanticStyles: ({ parsed }) =>
    (parsed?.nodes("symbol") ?? []).flatMap((n): SemanticStyle[] => {
      const bound = n.boundBy();
      return bound ? [{ at: n, attributes: { param: bound.index } }] : [];
    }),
}));
