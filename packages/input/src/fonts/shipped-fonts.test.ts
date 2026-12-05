import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { generateFontStylesheet } from "./generate.js";

// The fonts the package ships (`fonts/<name>`), as an input author gets them
// from the package: each one's upstream OTF, the file its stylesheet loads
// (the upstream WOFF2 where the release has one), and the most its
// stylesheet may weigh, plain and gzipped.

const fonts = [
  {
    name: "stix-two",
    font: "STIXTwoMath-Regular.otf",
    loads: "STIXTwoMath-Regular.woff2",
    kilobytes: 300,
    gzipped: 45,
  },
  {
    name: "latin-modern",
    font: "latinmodern-math.otf",
    loads: "latinmodern-math.otf",
    kilobytes: 550,
    gzipped: 60,
  },
  {
    name: "tex-gyre-termes",
    font: "texgyretermes-math.otf",
    loads: "texgyretermes-math.otf",
    kilobytes: 400,
    gzipped: 45,
  },
  {
    name: "tex-gyre-pagella",
    font: "texgyrepagella-math.otf",
    loads: "texgyrepagella-math.otf",
    kilobytes: 500,
    gzipped: 50,
  },
  {
    name: "libertinus",
    font: "LibertinusMath-Regular.otf",
    loads: "LibertinusMath-Regular.otf",
    kilobytes: 250,
    gzipped: 35,
  },
  {
    name: "ibm-math",
    font: "IBMPlexMath-Regular.otf",
    loads: "IBMPlexMath-Regular.woff2",
    kilobytes: 600,
    gzipped: 75,
  },
  {
    name: "euler",
    font: "Euler-Math.otf",
    loads: "Euler-Math.otf",
    kilobytes: 250,
    gzipped: 30,
  },
];

describe.each(fonts)(
  "the shipped $name",
  ({ name, font, loads, kilobytes, gzipped }) => {
    const folder = new URL(`../../fonts/${name}/`, import.meta.url);

    test(`its stylesheet is the generator's, loading ${loads}`, () => {
      const otf = readFileSync(new URL(font, folder));
      const { stylesheet } = generateFontStylesheet(otf, {
        name,
        fontUrl: loads,
      });
      // Out of date? Run `pnpm generate-fonts` in packages/input.
      expect(readFileSync(new URL(`${name}.css`, folder), "utf8")).toBe(
        stylesheet,
      );
    });

    test(`its stylesheet is under ${kilobytes} KB, and ${gzipped} KB gzipped`, () => {
      const css = readFileSync(new URL(`${name}.css`, folder));
      expect(css.byteLength).toBeLessThan(kilobytes * 1000);
      expect(gzipSync(css).byteLength).toBeLessThan(gzipped * 1000);
    });

    test(`@math-libraries/input/fonts/${name}.css resolves to it`, () => {
      const require = createRequire(import.meta.url);
      expect(require.resolve(`@math-libraries/input/fonts/${name}.css`)).toBe(
        new URL(`${name}.css`, folder).pathname,
      );
    });
  },
);
