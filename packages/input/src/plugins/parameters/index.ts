import { definePlugin } from "../../plugin.js";
import type { SemanticStyle } from "../../semantic-style.js";

// The `parameters` plugin (ADR 0035), a styler in `defaults()`: every symbol
// a binder binds is tagged with its index among the binder's bound symbols.
// The default stylesheet doesn't draw the tag: `parameter-colors.css`, in
// `dom/`, is a separate import that colors parameters by their index.

/**
 * AI-GENERATED DESCRIPTION: The plugin that tags every bound variable with
 * its position among its binder's parameters, so a stylesheet can color
 * parameters.
 *
 * A binder is a function definition, a lambda, a limit or a set-builder. Each
 * symbol it binds gets `data-math-param="<index>"`, counting from 0, both
 * where it's bound and where it's used: in `f(x, y) = x² + y²` every `x` is
 * tagged 0 and every `y` 1. A free variable isn't tagged, even if a bound one
 * elsewhere has the same name.
 *
 * `defaults.css` doesn't draw the tag. Import
 * `@math-libraries/input/dom/parameter-colors.css` to color parameters by
 * index.
 */
export const parameters = definePlugin("parameters", () => ({
  semanticStyles: ({ parsed }) =>
    (parsed?.nodes("symbol") ?? []).flatMap((n): SemanticStyle[] => {
      const bound = n.boundBy();
      return bound ? [{ at: n, attributes: { param: bound.index } }] : [];
    }),
}));
