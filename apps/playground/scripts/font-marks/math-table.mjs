// PROTOTYPE, kept as a reference for the real font stylesheet generator: the
// scripts that generated src/lab/font-marks.css from the system's STIX Two
// Math (macOS). Not part of the build; to run it, make fontkitten resolvable,
// after adding it as a dev dependency (it is only a transitive dependency now).
// Reads STIX Two Math's MATH table (constants + MathVariants) and glyph outlines.
import { readFileSync } from "node:fs";
import { create } from "fontkitten";

export const FONT_PATH = "/System/Library/Fonts/Supplemental/STIXTwoMath.otf";

const CONSTANT_NAMES = [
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
];

export function load() {
  const bytes = readFileSync(FONT_PATH);
  const font = create(bytes);
  const entry = font.directory.tables.MATH;
  const view = new DataView(
    bytes.buffer,
    bytes.byteOffset + entry.offset,
    entry.length,
  );
  const u16 = (o) => view.getUint16(o);
  const i16 = (o) => view.getInt16(o);

  const constantsAt = u16(4);
  const variantsAt = u16(8);

  const constants = {
    scriptPercentScaleDown: i16(constantsAt),
    scriptScriptPercentScaleDown: i16(constantsAt + 2),
    delimitedSubFormulaMinHeight: u16(constantsAt + 4),
    displayOperatorMinHeight: u16(constantsAt + 6),
  };
  CONSTANT_NAMES.forEach((name, i) => {
    constants[name] = i16(constantsAt + 8 + 4 * i);
  });

  function coverage(at) {
    const format = u16(at);
    const glyphs = [];
    if (format === 1) {
      const n = u16(at + 2);
      for (let i = 0; i < n; i++) glyphs.push(u16(at + 4 + 2 * i));
    } else {
      const n = u16(at + 2);
      for (let i = 0; i < n; i++) {
        const r = at + 4 + 6 * i;
        const start = u16(r),
          end = u16(r + 2),
          index = u16(r + 4);
        for (let g = start; g <= end; g++) glyphs[index + g - start] = g;
      }
    }
    return glyphs;
  }

  function construction(at) {
    const assemblyAt = u16(at);
    const count = u16(at + 2);
    const variants = [];
    for (let i = 0; i < count; i++) {
      variants.push({
        glyph: u16(at + 4 + 4 * i),
        advance: u16(at + 6 + 4 * i),
      });
    }
    let assembly = null;
    if (assemblyAt) {
      const a = at + assemblyAt;
      const partCount = u16(a + 4);
      const parts = [];
      for (let i = 0; i < partCount; i++) {
        const p = a + 6 + 10 * i;
        parts.push({
          glyph: u16(p),
          startConnector: u16(p + 2),
          endConnector: u16(p + 4),
          fullAdvance: u16(p + 6),
          extender: (u16(p + 8) & 1) === 1,
        });
      }
      assembly = { italicsCorrection: i16(a), parts };
    }
    return { variants, assembly };
  }

  const v = variantsAt;
  const minConnectorOverlap = u16(v);
  const vertCoverage = coverage(v + u16(v + 2));
  const horizCoverage = coverage(v + u16(v + 4));
  const vertCount = u16(v + 6);
  const horizCount = u16(v + 8);
  const vertical = new Map();
  const horizontal = new Map();
  for (let i = 0; i < vertCount; i++) {
    vertical.set(vertCoverage[i], construction(v + u16(v + 10 + 2 * i)));
  }
  for (let i = 0; i < horizCount; i++) {
    horizontal.set(
      horizCoverage[i],
      construction(v + u16(v + 10 + 2 * vertCount + 2 * i)),
    );
  }
  return { font, constants, minConnectorOverlap, vertical, horizontal };
}
