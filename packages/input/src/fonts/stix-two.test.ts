import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { generateFontStylesheet } from "./generate.js";

// The shipped STIX Two Math folder (`fonts/stix-two`), as an input author
// gets it from the package.

const folder = new URL("../../fonts/stix-two/", import.meta.url);

describe("the shipped STIX Two Math", () => {
  test("its stylesheet is the generator's, loading the WOFF2", () => {
    const otf = readFileSync(new URL("STIXTwoMath-Regular.otf", folder));
    const { stylesheet } = generateFontStylesheet(otf, {
      name: "stix-two",
      fontUrl: "STIXTwoMath-Regular.woff2",
    });
    // Out of date? Run `pnpm generate-fonts` in packages/input.
    expect(readFileSync(new URL("stix-two.css", folder), "utf8")).toBe(
      stylesheet,
    );
  });

  test("its stylesheet is small: under 300 KB, and 45 KB gzipped", () => {
    const css = readFileSync(new URL("stix-two.css", folder));
    expect(css.byteLength).toBeLessThan(300_000);
    expect(gzipSync(css).byteLength).toBeLessThan(45_000);
  });

  test("@math-libraries/input/fonts/stix-two.css resolves to it", () => {
    const require = createRequire(import.meta.url);
    expect(require.resolve("@math-libraries/input/fonts/stix-two.css")).toBe(
      new URL("stix-two.css", folder).pathname,
    );
  });
});
