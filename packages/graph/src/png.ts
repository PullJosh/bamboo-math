/**
 * Turns the graphs that `@bamboo-math/graph` draws into PNG images, for places
 * that can't show SVG, such as emails and documents. Use {@link svgToPng}.
 *
 * It's separate from the main package because it uses a native library, which
 * runs in Node.js and not in a browser.
 *
 * @packageDocumentation
 */

import { Resvg } from "@resvg/resvg-js";
import { withPngScale } from "./png-scale.js";

/** The options you can give {@link svgToPng}, to set how sharp the PNG is. */
export interface PngOptions {
  /**
   * How many times larger to draw the image, across and down, so that it looks
   * sharp. A 480-pixel-wide image at a scale of 2 has 960 pixels across, but
   * documents still show it at its original size.
   *
   * Defaults to 2, which looks sharp on most screens. For printing, 3 gives
   * about 300 pixels per inch.
   */
  readonly scale?: number;
}

/**
 * Turns a graph from `graphImage` into a PNG file, for places that don't accept
 * SVG, such as many documents and emails. It runs in Node.
 *
 * Install `@resvg/resvg-js` as well, which does the drawing and isn't installed
 * with this package. In a browser, draw the SVG on a canvas instead, and see
 * `withPngScale`.
 *
 * The PNG has extra pixels, so that it's sharp, and says what size it's meant
 * to be, so that documents don't show it too large.
 *
 * @param svg - The `svg` that `graphImage` returned.
 * @param options - How sharp to make the PNG. By default it has twice the
 * image's pixels, across and down.
 * @returns The PNG file's bytes, ready to write to a file or send.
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
