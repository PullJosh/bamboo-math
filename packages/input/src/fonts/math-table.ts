// A reader for the OpenType `MATH` table: the font's math constants, the
// sizes and assemblies of its stretchy glyphs, and its italic corrections.
// See https://learn.microsoft.com/en-us/typography/opentype/spec/math.

/**
 * The `MathConstants` subtable, in font units, except the two
 * `…PercentScaleDown` values, which are percentages.
 */
export type MathConstants = Record<(typeof constantNames)[number], number>;

/** A glyph's construction in one direction, from `MathVariants`. */
export interface GlyphConstruction {
  /**
   * The glyph's drawn sizes, smallest first, the first usually the glyph
   * itself. `advance` is the size's height (vertical) or width (horizontal).
   */
  variants: { glyph: number; advance: number }[];
  /** How to assemble the glyph to any larger size, when the font can. */
  assembly: GlyphAssembly | null;
}

/** A glyph assembly's parts, bottom to top or left to right. */
export interface GlyphAssembly {
  italicsCorrection: number;
  parts: {
    glyph: number;
    startConnector: number;
    endConnector: number;
    fullAdvance: number;
    /** Repeated (here, stretched) to make the assembly longer. */
    extender: boolean;
  }[];
}

/** A math font's `MATH` table, keyed by glyph ID. */
export interface MathTable {
  constants: MathConstants;
  /** How far an assembly's parts overlap at least, in font units. */
  minConnectorOverlap: number;
  vertical: Map<number, GlyphConstruction>;
  horizontal: Map<number, GlyphConstruction>;
  /** From `MathItalicsCorrectionInfo`, in font units. */
  italicsCorrection: Map<number, number>;
}

/** The constants in their order in the table, each after the first four a value record. */
const constantNames = [
  "scriptPercentScaleDown",
  "scriptScriptPercentScaleDown",
  "delimitedSubFormulaMinHeight",
  "displayOperatorMinHeight",
  "mathLeading",
  "axisHeight",
  "accentBaseHeight",
  "flattenedAccentBaseHeight",
  "subscriptShiftDown",
  "subscriptTopMax",
  "subscriptBaselineDropMin",
  "superscriptShiftUp",
  "superscriptShiftUpCramped",
  "superscriptBottomMin",
  "superscriptBaselineDropMax",
  "subSuperscriptGapMin",
  "superscriptBottomMaxWithSubscript",
  "spaceAfterScript",
  "upperLimitGapMin",
  "upperLimitBaselineRiseMin",
  "lowerLimitGapMin",
  "lowerLimitBaselineDropMin",
  "stackTopShiftUp",
  "stackTopDisplayStyleShiftUp",
  "stackBottomShiftDown",
  "stackBottomDisplayStyleShiftDown",
  "stackGapMin",
  "stackDisplayStyleGapMin",
  "stretchStackTopShiftUp",
  "stretchStackBottomShiftDown",
  "stretchStackGapAboveMin",
  "stretchStackGapBelowMin",
  "fractionNumeratorShiftUp",
  "fractionNumeratorDisplayStyleShiftUp",
  "fractionDenominatorShiftDown",
  "fractionDenominatorDisplayStyleShiftDown",
  "fractionNumeratorGapMin",
  "fractionNumDisplayStyleGapMin",
  "fractionRuleThickness",
  "fractionDenominatorGapMin",
  "fractionDenomDisplayStyleGapMin",
  "skewedFractionHorizontalGap",
  "skewedFractionVerticalGap",
  "overbarVerticalGap",
  "overbarRuleThickness",
  "overbarExtraAscender",
  "underbarVerticalGap",
  "underbarRuleThickness",
  "underbarExtraDescender",
  "radicalVerticalGap",
  "radicalDisplayStyleVerticalGap",
  "radicalRuleThickness",
  "radicalExtraAscender",
  "radicalKernBeforeDegree",
  "radicalKernAfterDegree",
  "radicalDegreeBottomRaisePercent",
] as const;

/** Thrown for a font without a `MATH` table, or one that isn't OTF or TTF. */
export class MathFontError extends Error {
  override name = "MathFontError";
}

/**
 * Reads the `MATH` table of an OTF or TTF font. Throws a `MathFontError`
 * when the font has none.
 */
export function readMathTable(bytes: Uint8Array): MathTable {
  const entry = findTable(bytes, "MATH");
  if (!entry) {
    throw new MathFontError(
      "The font has no MATH table, so it isn't a math font and can't be fitted to the input.",
    );
  }
  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset + entry.offset,
    entry.length,
  );
  const u16 = (at: number) => view.getUint16(at);
  const i16 = (at: number) => view.getInt16(at);

  const constantsAt = u16(4);
  const glyphInfoAt = u16(6);
  const variantsAt = u16(8);

  const constants = {} as MathConstants;
  constantNames.forEach((name, i) => {
    // Two int16 percentages and two uint16 heights, then value records (a
    // value and a device table offset), then the last, an int16 percentage,
    // which reads the same way as a record's value.
    if (i < 2) constants[name] = i16(constantsAt + 2 * i);
    else if (i < 4) constants[name] = u16(constantsAt + 2 * i);
    else constants[name] = i16(constantsAt + 8 + 4 * (i - 4));
  });

  function coverage(at: number): number[] {
    const glyphs: number[] = [];
    const count = u16(at + 2);
    if (u16(at) === 1) {
      for (let i = 0; i < count; i++) glyphs.push(u16(at + 4 + 2 * i));
    } else {
      for (let i = 0; i < count; i++) {
        const range = at + 4 + 6 * i;
        const start = u16(range);
        const end = u16(range + 2);
        const index = u16(range + 4);
        for (let glyph = start; glyph <= end; glyph++) {
          glyphs[index + glyph - start] = glyph;
        }
      }
    }
    return glyphs;
  }

  function construction(at: number): GlyphConstruction {
    const assemblyOffset = u16(at);
    const count = u16(at + 2);
    const variants = [];
    for (let i = 0; i < count; i++) {
      variants.push({
        glyph: u16(at + 4 + 4 * i),
        advance: u16(at + 6 + 4 * i),
      });
    }
    let assembly: GlyphAssembly | null = null;
    if (assemblyOffset) {
      const a = at + assemblyOffset;
      const parts = [];
      for (let i = 0; i < u16(a + 4); i++) {
        const part = a + 6 + 10 * i;
        parts.push({
          glyph: u16(part),
          startConnector: u16(part + 2),
          endConnector: u16(part + 4),
          fullAdvance: u16(part + 6),
          extender: (u16(part + 8) & 1) === 1,
        });
      }
      assembly = { italicsCorrection: i16(a), parts };
    }
    return { variants, assembly };
  }

  const v = variantsAt;
  const vertical = new Map<number, GlyphConstruction>();
  const horizontal = new Map<number, GlyphConstruction>();
  const verticalCount = u16(v + 6);
  const horizontalCount = u16(v + 8);
  if (verticalCount) {
    const glyphs = coverage(v + u16(v + 2));
    for (let i = 0; i < verticalCount; i++) {
      vertical.set(glyphs[i], construction(v + u16(v + 10 + 2 * i)));
    }
  }
  if (horizontalCount) {
    const glyphs = coverage(v + u16(v + 4));
    for (let i = 0; i < horizontalCount; i++) {
      const at = u16(v + 10 + 2 * verticalCount + 2 * i);
      horizontal.set(glyphs[i], construction(v + at));
    }
  }

  const italicsCorrection = new Map<number, number>();
  const italicsAt = glyphInfoAt && u16(glyphInfoAt);
  if (italicsAt) {
    const at = glyphInfoAt + italicsAt;
    const glyphs = coverage(at + u16(at));
    for (let i = 0; i < u16(at + 2); i++) {
      italicsCorrection.set(glyphs[i], i16(at + 4 + 4 * i));
    }
  }

  return {
    constants,
    minConnectorOverlap: u16(v),
    vertical,
    horizontal,
    italicsCorrection,
  };
}

/** Finds a table in an OTF or TTF font's table directory. */
function findTable(
  bytes: Uint8Array,
  tag: string,
): { offset: number; length: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(0);
  // TrueType outlines (0x00010000 or "true") or CFF outlines ("OTTO").
  if (
    version !== 0x00010000 &&
    version !== 0x74727565 &&
    version !== 0x4f54544f
  ) {
    throw new MathFontError(
      "The font isn't an OTF or TTF file. Collections and web fonts (WOFF, WOFF2) can't be read; use the OTF or TTF the font was released as.",
    );
  }
  const count = view.getUint16(4);
  for (let i = 0; i < count; i++) {
    const record = 12 + 16 * i;
    const name = String.fromCharCode(...bytes.subarray(record, record + 4));
    if (name === tag) {
      return {
        offset: view.getUint32(record + 8),
        length: view.getUint32(record + 12),
      };
    }
  }
  return null;
}
