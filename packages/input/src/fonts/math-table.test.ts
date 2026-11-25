import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { readMathTable } from "./math-table.js";

// STIX Two Math 2.13 b171, as released. The expected values were read from
// the same file with fontTools, not with this parser.
const stixTwoMath = readFileSync(
  new URL(
    "../../test-fixtures/stix-two-math/STIXTwoMath-Regular.otf",
    import.meta.url,
  ),
);

const table = readMathTable(stixTwoMath);

describe("readMathTable", () => {
  test.each([
    ["scriptPercentScaleDown", 70],
    ["scriptScriptPercentScaleDown", 55],
    ["delimitedSubFormulaMinHeight", 1325],
    ["displayOperatorMinHeight", 1800],
    ["mathLeading", 150],
    ["axisHeight", 258],
    ["subscriptShiftDown", 210],
    ["superscriptShiftUp", 360],
    ["spaceAfterScript", 40],
    ["stackGapMin", 150],
    ["fractionNumeratorGapMin", 68],
    ["fractionRuleThickness", 68],
    ["fractionDenominatorGapMin", 68],
    ["overbarRuleThickness", 68],
    ["radicalRuleThickness", 68],
    ["radicalKernAfterDegree", -335],
  ] as const)("reads the constant %s", (name, value) => {
    expect(table.constants[name]).toBe(value);
  });

  test("reads the overlap between an assembly's parts", () => {
    expect(table.minConnectorOverlap).toBe(100);
  });

  test("reads a vertical glyph's sizes and assembly", () => {
    // The paren, glyph 1064.
    expect(table.vertical.get(1064)).toEqual({
      variants: [
        { glyph: 1064, advance: 933 },
        { glyph: 1301, advance: 1187 },
        { glyph: 1302, advance: 1427 },
        { glyph: 1303, advance: 1667 },
        { glyph: 1304, advance: 1907 },
        { glyph: 1305, advance: 2145 },
        { glyph: 1306, advance: 2385 },
        { glyph: 1307, advance: 2625 },
        { glyph: 1308, advance: 2865 },
        { glyph: 1309, advance: 3101 },
        { glyph: 1310, advance: 3341 },
        { glyph: 1311, advance: 3581 },
        { glyph: 1312, advance: 3821 },
      ],
      assembly: {
        italicsCorrection: 0,
        parts: [
          {
            glyph: 4862,
            startConnector: 0,
            endConnector: 250,
            fullAdvance: 1273,
            extender: false,
          },
          {
            glyph: 4861,
            startConnector: 1000,
            endConnector: 1000,
            fullAdvance: 1252,
            extender: true,
          },
          {
            glyph: 4860,
            startConnector: 250,
            endConnector: 0,
            fullAdvance: 1273,
            extender: false,
          },
        ],
      },
    });
  });

  test("reads an assembly's italic correction", () => {
    // The integral, glyph 1698.
    expect(table.vertical.get(1698)?.assembly?.italicsCorrection).toBe(80);
  });

  test("reads a glyph with sizes and no assembly", () => {
    // The summation sign, glyph 1646.
    expect(table.vertical.get(1646)).toEqual({
      variants: [
        { glyph: 1646, advance: 1031 },
        { glyph: 1647, advance: 1326 },
      ],
      assembly: null,
    });
  });

  test("reads a horizontal glyph's sizes and assembly", () => {
    // The overbrace, glyph 2105, with a middle piece between two extenders.
    const overbrace = table.horizontal.get(2105);
    expect(overbrace?.variants.map((v) => v.advance)).toEqual([
      631, 1001, 1501, 1771, 2181, 2601,
    ]);
    expect(
      overbrace?.assembly?.parts.map((p) => [p.glyph, p.extender]),
    ).toEqual([
      [2106, false],
      [2073, true],
      [2107, false],
      [2073, true],
      [2108, false],
    ]);
  });

  test("reads every stretchy glyph", () => {
    expect(table.vertical.size).toBe(118);
    expect(table.horizontal.size).toBe(47);
  });

  test("reads italic corrections", () => {
    expect(table.italicsCorrection.size).toBe(889);
    // The integral, glyph 1698.
    expect(table.italicsCorrection.get(1698)).toBe(230);
  });

  test("a font without a MATH table is an error", () => {
    // A font with one table, `head`, in its directory.
    const font = new Uint8Array(28);
    const view = new DataView(font.buffer);
    view.setUint32(0, 0x00010000);
    view.setUint16(4, 1);
    font.set([0x68, 0x65, 0x61, 0x64], 12);
    expect(() => readMathTable(font)).toThrow(
      "The font has no MATH table, so it isn't a math font and can't be fitted to the input.",
    );
  });

  test("a web font is an error", () => {
    const font = new Uint8Array(12);
    font.set([0x77, 0x4f, 0x46, 0x32]); // wOF2
    expect(() => readMathTable(font)).toThrow(/isn't an OTF or TTF file/);
  });
});
