import { Resvg } from "@resvg/resvg-js";
import { withPngScale } from "./png-scale.js";

/** How {@link svgToPng} makes a PNG. */
export interface PngOptions {
  /**
   * How many pixels to draw for each of the image's
   * own, across and down. 2 unless given, which looks sharp on most screens;
   * 3 prints at about 300 to an inch.
   */
  readonly scale?: number;
}

/**
 * Draws an SVG from `graphImage` as a PNG, in Node.
 * It's marked with its scale, so documents show it at the size it was made
 * for.
 *
 * It needs `@resvg/resvg-js`, which isn't installed with this package. In a
 * browser, draw the SVG on a canvas instead.
 *
 * @param svg - The `svg` of an image.
 * @returns The PNG file's bytes.
 *
 * @example
 * ```ts
 * import { writeFile } from "node:fs/promises";
 * import { graphImage } from "@bamboo-math/graph";
 * import { svgToPng } from "@bamboo-math/graph/png";
 *
 * const { svg } = graphImage({ rows: ["y = x^2"] });
 * await writeFile("parabola.png", svgToPng(svg));
 * ```
 */
export function svgToPng(
  svg: string,
  { scale = 2 }: PngOptions = {},
): Uint8Array<ArrayBuffer> {
  const drawn = new Resvg(svg, {
    fitTo: { mode: "zoom", value: scale },
    // Text is drawn as outlines, so there's no need to look for fonts.
    font: { loadSystemFonts: false },
  }).render();
  return withPngScale(drawn.asPng(), scale);
}
