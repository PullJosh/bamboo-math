// Turns an SVG into a PNG, in the browser.
import { withPngScale, type GraphImage } from "@bamboo-math/graph";

/** An image as a PNG, with `scale` pixels for each of its own. */
export async function pngOf(
  { svg, width, height }: Pick<GraphImage, "svg" | "width" | "height">,
  scale: number,
): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const drawn = new Image();
    drawn.src = url;
    await drawn.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    canvas
      .getContext("2d")!
      .drawImage(drawn, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/png"),
    );
    if (!blob) throw new Error("The canvas gave no PNG.");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return new Blob([withPngScale(bytes, scale)], { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
