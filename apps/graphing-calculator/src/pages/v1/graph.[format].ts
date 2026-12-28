// Images of graphs by address, such as `/v1/graph.png?eq=y=x^2`, for anyone to
// use in a document or a page. Documented in `docs/image-urls.md`. What an
// address gives must never change: see `src/image/url.ts`.
import { svgToPng } from "@bamboo-math/graph/png";
import type { APIRoute } from "astro";
import { BadImageUrl, imageFromQuery } from "../../image/url";
import { TookTooLong, within } from "../../image/within";

export const prerender = false;

/** How long an image's math can take, in milliseconds. */
const deadline = 4000;

/** The longest query read, in characters. */
const longestQuery = 16_000;

const formats = {
  png: "image/png",
  svg: "image/svg+xml",
  txt: "text/plain; charset=utf-8",
} as const;

const everywhere = {
  "Access-Control-Allow-Origin": "*",
  "Cross-Origin-Resource-Policy": "cross-origin",
  "X-Content-Type-Options": "nosniff",
  // An SVG opened by itself is a page, so it's kept from doing anything.
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
};

const refused = (status: number, message: string) =>
  new Response(`${message}\n`, {
    status,
    headers: {
      ...everywhere,
      "Content-Type": formats.txt,
      "Cache-Control": "public, max-age=60",
    },
  });

export const GET: APIRoute = ({ params, url }) => {
  const format = params.format as keyof typeof formats;
  if (!Object.hasOwn(formats, format)) {
    return refused(404, "Images are graph.png, graph.svg or graph.txt.");
  }
  if (url.search.length > longestQuery) {
    return refused(414, "That address is too long.");
  }
  try {
    const body = within(deadline, () => {
      const { image, scale } = imageFromQuery(url.search);
      if (format === "png") return svgToPng(image.svg, { scale });
      return format === "svg" ? image.svg : image.alt;
    });
    return new Response(body, {
      headers: {
        ...everywhere,
        "Content-Type": formats[format],
        // An address always gives the same image, so whoever serves these
        // keeps them. Browsers ask again daily, in case one was drawn wrong.
        "Cache-Control": "public, max-age=86400, s-maxage=31536000",
      },
    });
  } catch (error) {
    if (error instanceof BadImageUrl) return refused(400, error.message);
    if (error instanceof TookTooLong) {
      return refused(422, "This graph takes too long to draw.");
    }
    console.error(error);
    return refused(500, "This graph couldn't be drawn.");
  }
};
