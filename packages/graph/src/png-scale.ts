// A PNG's pixels say nothing of its size, so one with extra pixels to print
// sharply is pasted into a document several times too large. A pHYs chunk
// says how many pixels there are to a meter.

let table: Uint32Array | undefined;

/** The checksum a PNG chunk ends with. */
function crc(bytes: Uint8Array): number {
  table ??= Uint32Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
  });
  let c = 0xffffffff;
  for (const byte of bytes) c = table[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Pixels to a meter at 96 to an inch, the size of a CSS pixel. */
const perMeter = 96 / 0.0254;

/**
 * Marks a PNG as having `scale` pixels for each
 * one it should look like it has, so that documents show it at the size it
 * was made for. Use it on a PNG drawn larger to print sharply.
 *
 * @param png - The PNG file's bytes, which are left as they are.
 * @param scale - How many of its pixels there are to each one it's shown as.
 * @returns The marked PNG file's bytes.
 *
 * @example
 * ```ts
 * import { withPngScale } from "@bamboo-math/graph";
 *
 * // A canvas with 3 times as many pixels as the image, across and down.
 * const canvas = document.querySelector("canvas")!;
 * const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done));
 * const png = withPngScale(new Uint8Array(await blob!.arrayBuffer()), 3);
 * ```
 */
export function withPngScale(
  png: Uint8Array,
  scale: number,
): Uint8Array<ArrayBuffer> {
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  const density = Math.round(perMeter * scale);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // pHYs
  view.setUint32(8, density);
  view.setUint32(12, density);
  chunk[16] = 1; // to a meter
  view.setUint32(17, crc(chunk.subarray(4, 17)));

  // Before the pixels, and in place of any there already.
  const from = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const kept: Uint8Array[] = [png.subarray(0, 8)];
  for (let at = 8; at + 12 <= png.length;) {
    const next = at + 12 + from.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (type !== "pHYs") kept.push(png.subarray(at, next));
    if (type === "IHDR") kept.push(chunk);
    at = next;
  }
  const made = new Uint8Array(
    kept.reduce((sum, { length }) => sum + length, 0),
  );
  let at = 0;
  for (const part of kept) {
    made.set(part, at);
    at += part.length;
  }
  return made;
}
