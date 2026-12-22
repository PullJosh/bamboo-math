import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { generateFontStylesheet } from "./generate.js";

// STIX Two Math 2.13 b171, as released. Expected values were read from the
// same file with fontTools, not with the generator.
const stixTwoMath = readFileSync(
  new URL("../../fonts/stix-two/STIXTwoMath-Regular.otf", import.meta.url),
);

const { stylesheet, licence, report } = generateFontStylesheet(stixTwoMath, {
  name: "stix-two",
  fontUrl: "STIXTwoMath-Regular.otf",
});

/** A selector list's selectors: its commas outside brackets and strings. */
function splitSelectorList(list: string): string[] {
  const selectors = [""];
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < list.length; i++) {
    const char = list[i];
    if (quoted) {
      if (char === "\\") selectors[selectors.length - 1] += list[i++];
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (char === "," && depth === 0) {
      selectors.push("");
      continue;
    }
    selectors[selectors.length - 1] += char;
  }
  return selectors.map((selector) => selector.trim());
}

describe("generateFontStylesheet", () => {
  test("starts the stylesheet with the font's copyright and licence", () => {
    expect(licence).toBe(
      [
        "/*",
        " * STIX Two Math Regular",
        " *",
        " * Copyright 2001-2021 The STIX Fonts Project Authors (https://github.com/stipub/stixfonts)",
        " *",
        " * STIX Fonts and STIX Two are trademarks of The Institute of Electrical and Electronics Engineers, Inc.",
        " *",
        " * This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: https://scripts.sil.org/OFL",
        " *",
        " * https://scripts.sil.org/OFL",
        " *",
        " * The marks and big operators below are drawn from the font's outlines, and are licensed as the font is.",
        " */",
      ].join("\n"),
    );
    expect(stylesheet.startsWith(`${licence}\n`)).toBe(true);
  });

  test("reports no fallback marks for a font that draws every one", () => {
    expect(report.fallbackMarks).toEqual([]);
  });

  test("reports the spacing numbers it sets and where they come from", () => {
    expect(report.spacing).toEqual([
      {
        property: "--bamboo-mark-thickness",
        value: "max(1px, 0.068em)",
        source: "MathConstants.fractionRuleThickness",
      },
      {
        property: "--bamboo-script-scale",
        value: "0.7",
        source: "MathConstants.scriptPercentScaleDown",
      },
      {
        property: "--bamboo-script-floor",
        value: "0.55",
        source: "MathConstants.scriptScriptPercentScaleDown",
      },
      {
        property: "--bamboo-integral-upper-shift",
        value: "0.54em",
        source: "the display integral's italic correction",
      },
      // The display integral's ink is 2.346em tall, centred half an
      // x-height (0.473em) up: its top 1.4095em above the baseline and its
      // foot 0.9365em below. In script ems (0.7):
      {
        // (1.4095 - 0.23) / 0.7
        property: "--bamboo-integral-upper-raise",
        value: "1.685em",
        source:
          "the display integral's height and MathConstants.superscriptBaselineDropMax",
      },
      {
        // The limits' line is 1.15em tall and the font's ascent and
        // descent are 0.762em and 0.238em, so the line ends 0.313em below
        // the baseline, and a script's baseline is 0.762 * 0.7em below its
        // top: (0.9365 + 0.16 - 0.313 - 0.5334) / 0.7
        property: "--bamboo-integral-gap",
        value: "0.3573em",
        source:
          "the display integral's depth and MathConstants.subscriptBaselineDropMin",
      },
    ]);
  });

  test("reports a bar's width as fixed, since its sizes fit no line, and a radical's as following its height", () => {
    expect(report.fixedWidthMarks).toContain("|");
    expect(report.fixedWidthMarks).not.toContain("(");
    expect(report.fixedWidthMarks).not.toContain("√");
  });

  test("reports the marks and big operators it draws", () => {
    expect(report.marks).toEqual(
      expect.arrayContaining(["(", ")", "[", "]", "{", "}", "⟨", "⟩", "√"]),
    );
    expect(report.marks).toEqual(expect.arrayContaining(["⏞", "⏟", "→"]));
    expect(report.marks).not.toContain("∑");
    expect(report.bigOperators).toEqual(
      expect.arrayContaining(["∑", "∏", "∫", "∮", "⋃", "⨁"]),
    );
  });

  test("scopes every rule to inputs that ask for the font", () => {
    const scope = '[data-bamboo][data-bamboo-font="stix-two"]';
    const rules = stylesheet
      .replace(/\/\*[\s\S]*?\*\//g, "")
      // Strings, such as `[data-char="{"]`, hold no braces or semicolons.
      .replace(/"(?:\\.|[^"\\])*"/g, (string) => string.replace(/[{};]/g, "_"))
      .match(/[^{};]+\{/g)!
      .map((selector) => selector.slice(0, -1).trim())
      .filter((selector) => !selector.startsWith("@"));
    const unscoped = rules
      .flatMap(splitSelectorList)
      .filter((selector) => !selector.startsWith(scope));
    expect(unscoped).toEqual([]);
  });

  test("sets the font, its name and its spacing on the input", () => {
    expect(stylesheet).toContain("--bamboo-font: stix-two;");
    expect(stylesheet).toContain("--bamboo-mark-thickness: max(1px, 0.068em);");
    expect(stylesheet).toContain('src: url("STIXTwoMath-Regular.otf")');
    expect(stylesheet).toContain("font-display: swap;");
  });

  test.each([
    ["the font's own italics", "stix-two/STIXTwoMath-Regular.otf", true],
    [
      "slanted, where the font's italics are its upright letters again",
      "euler/Euler-Math.otf",
      false,
    ],
  ])("draws letters as %s", (_, file, italics) => {
    const font = readFileSync(new URL(`../../fonts/${file}`, import.meta.url));
    const result = generateFontStylesheet(font, {
      name: "test",
      fontUrl: "test.otf",
    });
    expect(result.report.italics).toBe(italics);
    expect(
      result.stylesheet.includes("--bamboo-letter-transform: math-auto;"),
    ).toBe(italics);
    expect(result.stylesheet.includes('font-family: "test-italic"')).toBe(
      italics,
    );
  });

  test("draws a mark's sizes by the TeX rule, then its assembly", () => {
    // The paren's base size is 0.933em tall and its largest 3.821em: each
    // size draws marks up to its height over 0.9, upright or turned to lie
    // across a stack, and the assembly draws longer ones.
    expect(stylesheet).toContain(
      "@container bamboo-mark (width <= 1.0367em) and (height <= 1.0367em)",
    );
    expect(stylesheet).toContain(
      "@container bamboo-mark (width <= 4.2456em) and (height <= 4.2456em)",
    );
    expect(stylesheet).toContain(
      "@container bamboo-mark not ((width <= 4.2456em) and (height <= 4.2456em))",
    );
  });

  test("draws pieces as SVG data URIs, not base64", () => {
    expect(stylesheet).toContain('url("data:image/svg+xml,<svg ');
    expect(stylesheet).not.toContain("base64");
  });

  test("a font without a MATH table is an error", () => {
    const font = new Uint8Array(12);
    new DataView(font.buffer).setUint32(0, 0x00010000);
    expect(() =>
      generateFontStylesheet(font, { name: "plain", fontUrl: "plain.ttf" }),
    ).toThrow(/has no MATH table/);
  });

  test("a name that isn't a CSS identifier is an error", () => {
    expect(() =>
      generateFontStylesheet(stixTwoMath, {
        name: 'stix"two',
        fontUrl: "STIXTwoMath-Regular.otf",
      }),
    ).toThrow(/name/);
  });
});
