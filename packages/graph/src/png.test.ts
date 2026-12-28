import { expect, test } from "vitest";
import { graphImage, withPngScale } from "./index.js";
import { svgToPng } from "./png.js";

/** A PNG's chunks, by type, in order. */
function chunksOf(png: Uint8Array): [type: string, body: DataView][] {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const found: [string, DataView][] = [];
  for (let at = 8; at < png.length;) {
    const size = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    found.push([type, new DataView(png.buffer, png.byteOffset + at + 8, size)]);
    at += 12 + size;
  }
  return found;
}

test("a PNG has the pixels and the density of its scale", () => {
  const { svg, width, height } = graphImage({ rows: ["y = x"], width: 200 });
  const chunks = chunksOf(svgToPng(svg, { scale: 3 }));
  const [, header] = chunks[0]!;
  expect([header.getUint32(0), header.getUint32(4)]).toEqual([
    3 * width,
    3 * height,
  ]);
  const [type, density] = chunks[1]!;
  expect(type).toBe("pHYs");
  // 288 pixels to an inch.
  expect(density.getUint32(0)).toBe(11339);
});

test("marking a PNG again replaces its scale", () => {
  const { svg } = graphImage({ rows: ["y = x"], width: 200 });
  const once = svgToPng(svg, { scale: 2 });
  expect(withPngScale(withPngScale(once, 1), 2)).toEqual(once);
});
