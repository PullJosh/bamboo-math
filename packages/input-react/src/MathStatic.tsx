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
 * The props of {@link MathStatic}: the strand to
 * draw, and the options {@link renderStatic} takes.
 */
export interface MathStaticProps<
  Plugins extends PluginList = readonly MathPlugin[],
> extends RenderStaticOptions<Plugins> {
  /** The math to draw. */
  value: Strand;
}

/**
 * Math that's only shown, drawn as a
 * {@link MathInput} draws it, in the size and color of the text around it.
 * It renders on the server, with `renderToString` or a framework's server
 * rendering, and needs no JavaScript on the page to show.
 *
 * It's {@link renderStatic}'s HTML, in a `<span>` with `display: contents`,
 * so it takes no room of its own. Load the same stylesheets as for an input
 * with the same plugins.
 *
 * @example
 * ```tsx
 * import { MathStatic } from "@bamboo-math/input-react";
 * import { chars } from "@bamboo-math/strands";
 * import "@bamboo-math/input/dom/defaults.css";
 *
 * const area = chars("πr");
 *
 * <p>
 *   The area is <MathStatic value={area} />.
 * </p>;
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
