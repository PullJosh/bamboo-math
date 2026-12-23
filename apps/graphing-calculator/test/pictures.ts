// What's on screen, as pixels.
import { page } from "vitest/browser";

export interface Picture {
  readonly width: number;
  readonly height: number;
  /** Red, green, blue and opacity for each pixel, from 0 to 255. */
  readonly data: Uint8ClampedArray;
}

/** A picture of an element as it looks on the page. */
export async function pictureOf(element: Element): Promise<Picture> {
  const base64 = await page.screenshot({
    element,
    base64: true,
    save: false,
  });
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height);
}

/** How many pixels of a picture are reddish, as the first row's graph is. */
export function redIn({ data }: Picture): number {
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [red, green, blue] = [data[i]!, data[i + 1]!, data[i + 2]!];
    if (red > green + 40 && red > blue + 40) count++;
  }
  return count;
}

/** How many pixels of a picture are exactly a color, as a curve is inside. */
export function colored({ data }: Picture, color: readonly number[]): number {
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (color.every((value, k) => data[i + k] === value)) count++;
  }
  return count;
}

/** How many pixels differ between two pictures of the same size. */
export function changed(a: Picture, b: Picture): number {
  let count = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const by = [0, 1, 2].map((k) => Math.abs(a.data[i + k]! - b.data[i + k]!));
    if (Math.max(...by) > 8) count++;
  }
  return count;
}
