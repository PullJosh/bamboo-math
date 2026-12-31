// Static math (#246): a strand drawn by `renderStatic` from
// `@bamboo-math/input`, which needs no DOM, so it renders on the server and
// shows with no JavaScript on the page.
import {
  renderStatic,
  type MathPlugin,
  type PluginList,
  type RenderStaticOptions,
} from "@bamboo-math/input";
import type { Strand } from "@bamboo-math/strands";
import { useMemo } from "react";

/**
 * The props you can give the React {@link MathStatic} component. Only `value`,
 * the math to show, is required. The rest change how it's drawn and read aloud,
 * and match the options of {@link renderStatic}.
 *
 * @typeParam Plugins - The type of the `plugins` list. TypeScript works it out
 * from the list you pass, and uses it to check the names in `overrides`.
 */
export interface MathStaticProps<
  Plugins extends PluginList = readonly MathPlugin[],
> extends RenderStaticOptions<Plugins> {
  /**
   * The math to show, as a strand: an array of characters and structures such
   * as fractions. It can be the `state.root` that a {@link MathInput} gives to
   * `onChange`. You can also make one from LaTeX, with
   * `latex().read("\\frac{1}{2}").result` from `@bamboo-math/latex`, or from
   * simple text, with `chars("2x+1")` from `@bamboo-math/strands`.
   */
  value: Strand;
}

/**
 * Shows math that can't be edited, such as a question or a worked solution, as
 * a React component. It looks just like the math in a {@link MathInput}, in the
 * size and color of the text around it.
 *
 * It works with server rendering, and the page needs no JavaScript to show it.
 * Import `@bamboo-math/input/dom/defaults.css` once in your app, as for an
 * input. If you give it `plugins` that have stylesheets of their own, import
 * those too.
 *
 * Screen readers read the math aloud in words, and copying it copies it as
 * plain text, such as `(x+1)/2`.
 *
 * The component wraps the HTML from {@link renderStatic} in a `<span>` with
 * `display: contents`, which doesn't affect the page's layout. Without React,
 * call that function yourself.
 *
 * @param props - Only `value` is required. See {@link MathStaticProps} for what
 * each one does.
 *
 * @example
 * ```tsx
 * import { MathStatic } from "@bamboo-math/input-react";
 * import "@bamboo-math/input/dom/defaults.css";
 * import { latex } from "@bamboo-math/latex";
 *
 * // Made once, outside the component. It's empty if the LaTeX can't be read.
 * const area = latex().read("\\pi r^2").result ?? [];
 *
 * function Question() {
 *   return (
 *     <p>
 *       The area is <MathStatic value={area} />.
 *     </p>
 *   );
 * }
 * ```
 */
export function MathStatic<const Plugins extends PluginList>({
  value,
  plugins,
  grammar,
  overrides,
  structsContext,
  font,
  label,
}: MathStaticProps<Plugins>) {
  const html = useMemo(
    () =>
      renderStatic(value, {
        plugins,
        grammar,
        overrides,
        structsContext,
        font,
        label,
      } as RenderStaticOptions<Plugins>),
    [value, plugins, grammar, overrides, structsContext, font, label],
  );
  return (
    <span
      style={{ display: "contents" }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
