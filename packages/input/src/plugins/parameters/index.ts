import { definePlugin } from "../../plugin.js";
import { isPartOfName } from "../name-subscripts.js";
import type { SemanticStyle } from "../../semantic-style.js";

// The `parameters` plugin (ADR 0035), a styler in `defaults()`: every symbol
// a binder binds is tagged with its index among the binder's bound symbols.
// The default stylesheet doesn't draw the tag: `parameter-colors.css`, in
// `dom/`, is a separate import that colors parameters by their index.

/**
 * Lets your CSS color the parameters of a function, so that every `x` in f(x,
 * y) = x² + y² is one color and every `y` is another. That helps a reader see
 * where each one is used.
 *
 * The plugin is included in `defaults()`, but nothing is colored until you
 * import `@bamboo-math/input/dom/parameter-colors.css`, which `defaults.css`
 * leaves out. To choose the colors yourself, set `--bamboo-param-0-color`,
 * `--bamboo-param-1-color` and so on, or write your own rules.
 *
 * For your own rules, each parameter is marked with `data-bamboo-param` and its
 * position, counting from 0. In the example above, `x` gets
 * `data-bamboo-param="0"` and `y` gets `data-bamboo-param="1"`, both in f(x, y)
 * and where they're used.
 *
 * Function definitions aren't the only math with parameters. Anything that
 * gives a variable its values within an expression counts, such as the n of a
 * sum. A variable that gets its value from elsewhere isn't marked, even if it
 * has the same name as a parameter in another part of the math.
 *
 * A letter that's part of a longer name isn't marked either, such as the x in
 * v_max. In a variable declared as indexed in the input's `structsContext`, the
 * subscript is a value and not part of the name, so a parameter there is
 * marked.
 */
export const parameters = definePlugin("parameters", () => ({
  semanticStyles: ({ parsed, structsContext }) =>
    (parsed?.nodes("symbol") ?? []).flatMap((n): SemanticStyle[] => {
      if (isPartOfName(n, structsContext)) return [];
      const bound = n.boundBy();
      return bound ? [{ at: n, attributes: { param: bound.index } }] : [];
    }),
}));
