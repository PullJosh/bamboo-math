// Draws the image editor's images, so slow math never freezes the page.
import { graphImage, type GraphImageOptions } from "@bamboo-math/graph";
import { imageFromQuery } from "./url";

/** An image to draw, and the query of the address that should give it. */
export interface DrawRequest {
  readonly options: GraphImageOptions;
  readonly query: string;
}

export type DrawReply =
  | {
      readonly image: ReturnType<typeof graphImage>;
      /** Whether the address gives the same image. */
      readonly linked: boolean;
    }
  | { readonly error: string };

/**
 * Whether an address gives this image. Math goes in one as text, and some
 * can't be read back from it, or not as the same thing.
 */
function gives(query: string, svg: string): boolean {
  try {
    return imageFromQuery(query).image.svg === svg;
  } catch {
    return false;
  }
}

function draw({ options, query }: DrawRequest): DrawReply {
  try {
    const image = graphImage(options);
    // The address has the automatic alt text, so one's own isn't compared.
    const plain =
      options.alt === undefined
        ? image
        : graphImage({ ...options, alt: undefined });
    return { image, linked: gives(query, plain.svg) };
  } catch (error) {
    if (error instanceof RangeError) return { error: error.message };
    throw error;
  }
}

addEventListener("message", (event: MessageEvent<DrawRequest>) => {
  postMessage(draw(event.data));
});
