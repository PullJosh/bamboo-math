// The font stylesheet generator (ADR 0033): reads a math font's MATH table
// and glyph outlines once, in Node, and writes the stylesheet that fits an
// input to the font. Never imported by the input's browser code.
import { create, type Font, type PathCommand } from "fontkitten";
import type { MarkCharacter } from "../drawing.js";
import {
  MathFontError,
  readMathTable,
  type GlyphConstruction,
  type MathTable,
} from "./math-table.js";

export { MathFontError, readMathTable } from "./math-table.js";
export type {
  GlyphAssembly,
  GlyphConstruction,
  MathConstants,
  MathTable,
} from "./math-table.js";

export interface FontStylesheetOptions {
  /**
   * The font's name in the input: `createInput({ font: name })` and
   * `data-math-font`. Letters, digits and hyphens, such as `stix-two`.
   */
  name: string;
  /** Where the stylesheet's `@font-face` finds the font, relative to it. */
  fontUrl: string;
}

/** What the generator could and couldn't fit, for its author to read. */
export interface FontReport {
  /** The characters the stylesheet draws as marks. */
  marks: string[];
  /** The big operators' signs it draws at the font's display size. */
  bigOperators: string[];
  /** The input's known mark characters the font has no drawing for. */
  fallbackMarks: string[];
  /** Marks whose width is their widest size's, not a curve of their height. */
  fixedWidthMarks: string[];
  /** The spacing numbers set from the font, and where each comes from. */
  spacing: { property: string; value: string; source: string }[];
}

export interface FontStylesheet {
  stylesheet: string;
  /** The comment the stylesheet starts with: the font's copyright and licence. */
  licence: string;
  report: FontReport;
}

/**
 * The mark characters the input knows (see `MarkCharacter`): upright ones,
 * then lying ones, each lying one with the upright character it is when
 * turned, for fonts with no horizontal drawing of it.
 */
const uprightMarks = [
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  "⟨",
  "⟩",
  "|",
  "‖",
  "√",
  "⌈",
  "⌉",
  "⌊",
  "⌋",
  "⟦",
  "⟧",
  "/",
  "\\",
  "↑",
  "↓",
  "↕",
] satisfies MarkCharacter[];
const lyingMarks = {
  "⏞": "{",
  "⏟": "}",
  "⎴": "[",
  "⎵": "]",
  "⏜": "(",
  "⏝": ")",
} satisfies Partial<Record<MarkCharacter, MarkCharacter>>;

// Every mark character is in one list or the other: a type error here
// names the ones missing.
const _everyMarkListed: Exclude<
  MarkCharacter,
  (typeof uprightMarks)[number] | keyof typeof lyingMarks
> extends never
  ? true
  : never = true;

/** N-ary operators, drawn at display size rather than stretched. */
function isBigOperator(codePoint: number): boolean {
  return (
    codePoint === 0x2140 ||
    (codePoint >= 0x220f && codePoint <= 0x2211) ||
    (codePoint >= 0x222b && codePoint <= 0x2233) ||
    (codePoint >= 0x22c0 && codePoint <= 0x22c3) ||
    (codePoint >= 0x2a00 && codePoint <= 0x2a1c) ||
    codePoint === 0x2afc ||
    codePoint === 0x2aff
  );
}

const radicals = new Set(["√", "∛", "∜"]);

/**
 * How short a drawn size may be next to the mark, as TeX's
 * `\delimiterfactor` has it: the smallest size at least 90% of its height.
 */
const sizeFactor = 0.9;

/**
 * Turns a math font (OTF or TTF bytes) into its font stylesheet. Throws a
 * `MathFontError` for a font without a `MATH` table. The font itself is
 * never changed: the stylesheet refers to it at `fontUrl`.
 */
export function generateFontStylesheet(
  bytes: Uint8Array,
  options: FontStylesheetOptions,
): FontStylesheet {
  const { name, fontUrl } = options;
  if (!/^[a-z][a-z0-9-]*$/i.test(name)) {
    throw new MathFontError(
      `The font's name "${name}" must start with a letter and hold only letters, digits and hyphens, such as "stix-two".`,
    );
  }
  const table = readMathTable(bytes);
  const font = create(
    Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength),
  );
  if (font.isCollection) {
    throw new MathFontError("Font collections can't be read.");
  }
  return new Writer(font, table, name, fontUrl).write();
}

/** The report as the `math-font` command prints it. */
export function formatReport(report: FontReport): string {
  const list = (chars: string[]) => (chars.length ? chars.join(" ") : "none");
  const width = Math.max(...report.spacing.map((s) => s.property.length));
  return [
    `Marks drawn by the font (${report.marks.length}): ${list(report.marks)}`,
    `Big operators drawn by the font (${report.bigOperators.length}): ${list(report.bigOperators)}`,
    `Marks left to the input's own drawing: ${list(report.fallbackMarks)}`,
    `Marks as wide as their widest size: ${list(report.fixedWidthMarks)}`,
    "Spacing numbers set:",
    ...report.spacing.map(
      (s) => `  ${s.property.padEnd(width)}  ${s.value}, from ${s.source}`,
    ),
  ].join("\n");
}

interface Box {
  /** The outline, in font units, y up. */
  commands: PathCommand[];
  /** Left and right: the advance, or the ink where it reaches further. */
  x0: number;
  x1: number;
  /** The ink's bottom and top. */
  y0: number;
  y1: number;
}

/** A piece to draw: a glyph cropped to a region of the font's plane. */
interface Piece {
  box: Box;
  /** The region, in font units: along x and y, its start and length. */
  x: number;
  width: number;
  y: number;
  height: number;
  /** Turned: transposed, so the glyph's y runs left to right. */
  turned: boolean;
  /** Stretched along the mark, out of its own proportions: an extender. */
  stretched?: boolean;
}

/** A mark drawn by the font, upright or lying. */
interface Mark {
  char: string;
  lying: boolean;
  construction: GlyphConstruction;
  /** Upright marks drawn lying, from the upright character's construction. */
  turned: boolean;
}

class Writer {
  private readonly upm: number;
  private readonly scope: string;
  private readonly boxes = new Map<number, Box>();

  constructor(
    private readonly font: Font,
    private readonly table: MathTable,
    private readonly name: string,
    private readonly fontUrl: string,
  ) {
    this.upm = font.unitsPerEm;
    this.scope = `[data-math-input][data-math-font="${name}"]`;
  }

  write(): FontStylesheet {
    const { table } = this;
    const chars = this.characters();
    const charOf = (glyph: number) => chars.get(glyph);

    const marks: Mark[] = [];
    const bigOperators: { char: string; construction: GlyphConstruction }[] =
      [];
    const upright = new Map<string, GlyphConstruction>();
    for (const [glyph, construction] of table.vertical) {
      const char = charOf(glyph);
      if (char === undefined || construction.variants.length === 0) continue;
      if (isBigOperator(char.codePointAt(0)!)) {
        bigOperators.push({ char, construction });
      } else {
        upright.set(char, construction);
        marks.push({ char, lying: false, construction, turned: false });
      }
    }
    const lying = new Set<string>();
    for (const [glyph, construction] of table.horizontal) {
      const char = charOf(glyph);
      if (char === undefined || upright.has(char)) continue;
      if (construction.variants.length === 0) continue;
      lying.add(char);
      marks.push({ char, lying: true, construction, turned: false });
    }
    for (const [char, uprightChar] of Object.entries(lyingMarks)) {
      const construction = upright.get(uprightChar);
      if (lying.has(char) || !construction) continue;
      marks.push({ char, lying: true, construction, turned: true });
    }

    const drawn = new Set(marks.map((m) => m.char));
    const fallbackMarks = [...uprightMarks, ...Object.keys(lyingMarks)].filter(
      (char) => !drawn.has(char),
    );

    // Marks drawn alike share their rules: the same pieces, or the mirror
    // image across the mark of an earlier mark's, such as `)` of `(`, which
    // draws that mark's pieces flipped.
    const groups: { leader: Mark; same: Mark[]; flipped: Mark[] }[] = [];
    const byDrawing = new Map<string, (typeof groups)[number]>();
    for (const mark of marks) {
      const key = (flip: boolean) =>
        `${mark.lying} ${mark.turned}\n` +
        this.mark(mark, "", (piece) => pieceKey(piece, flip, mark)).css;
      const mirrored = byDrawing.get(key(true));
      const same = byDrawing.get(key(false));
      if (same) same.same.push(mark);
      else if (mirrored) mirrored.flipped.push(mark);
      else {
        const group = { leader: mark, same: [mark], flipped: [] };
        groups.push(group);
        byDrawing.set(key(false), group);
      }
    }

    const fixedWidthMarks: string[] = [];
    const fitted: string[] = [];
    const markRules = groups.map(({ leader, same, flipped }) => {
      const members = [...same, ...flipped];
      const selector = `${this.scope} .math-mark${is(members.map((m) => m.char))}`;
      const { description, css, fixed } = this.mark(leader, selector, (piece) =>
        this.uri(piece),
      );
      for (const mark of members) {
        if (!mark.lying) (fixed ? fixedWidthMarks : fitted).push(mark.char);
      }
      const others = (list: Mark[]) => list.map((m) => m.char).join(" ");
      const comments = [
        description,
        ...(same.length > 1
          ? [`Drawn the same: ${others(same.slice(1))}.`]
          : []),
        ...(flipped.length ? [`Drawn mirrored: ${others(flipped)}.`] : []),
      ];
      const flip = flipped.length
        ? [
            `${this.scope} .math-mark${is(flipped.map((m) => m.char))}::before {\n  transform: ${leader.lying ? "scaleY(-1)" : "scaleX(-1)"};\n}`,
          ]
        : [];
      return [`/* ${comments.join(" ")} */`, css, ...flip].join("\n\n");
    });
    const operatorRules = bigOperators.map(({ char, construction }) =>
      this.bigOperator(char, construction),
    );

    const spacing = this.spacing(bigOperators);
    const licence = this.licence();
    const stylesheet = [
      licence,
      this.input(spacing, bigOperators),
      this.common(
        marks.map((m) => m.char),
        fitted,
        bigOperators.map((b) => b.char),
      ),
      ...markRules,
      ...operatorRules,
    ].join("\n\n");

    return {
      stylesheet: `${stylesheet}\n`,
      licence,
      report: {
        marks: marks.map((m) => m.char),
        bigOperators: bigOperators.map((b) => b.char),
        fallbackMarks,
        fixedWidthMarks,
        spacing,
      },
    };
  }

  /** Each encoded glyph's character, by glyph ID: its lowest code point. */
  private characters(): Map<number, string> {
    const chars = new Map<number, string>();
    const codePoints = [...this.font.characterSet].sort((a, b) => a - b);
    for (const codePoint of codePoints) {
      const { id } = this.font.glyphForCodePoint(codePoint);
      if (id !== 0 && !chars.has(id)) {
        chars.set(id, String.fromCodePoint(codePoint));
      }
    }
    return chars;
  }

  private licence(): string {
    const { font } = this;
    const fields = [
      font.getName("fullName") ?? font.familyName,
      font.getName("copyright"),
      font.getName("trademark"),
      font.getName("license"),
      font.getName("licenseURL"),
      "The marks and big operators below are drawn from the font's outlines, and are licensed as the font is.",
    ].filter((field): field is string => !!field?.trim());
    const lines = fields
      .map((field) => field.replace(/\*\//g, "* /").trim().split(/\r?\n/))
      .map((paragraph) => paragraph.map((line) => ` * ${line}`.trimEnd()))
      .flatMap((paragraph, i) => (i ? [" *", ...paragraph] : paragraph));
    return ["/*", ...lines, " */"].join("\n");
  }

  private spacing(
    bigOperators: { char: string; construction: GlyphConstruction }[],
  ): FontReport["spacing"] {
    const { constants } = this.table;
    const spacing: FontReport["spacing"] = [];
    if (constants.fractionRuleThickness > 0) {
      spacing.push({
        property: "--math-input-mark-thickness",
        value: `max(1px, ${this.em(constants.fractionRuleThickness)})`,
        source: "MathConstants.fractionRuleThickness",
      });
    }
    if (constants.scriptPercentScaleDown > 0) {
      spacing.push({
        property: "--math-input-script-scale",
        value: `${constants.scriptPercentScaleDown / 100}`,
        source: "MathConstants.scriptPercentScaleDown",
      });
    }
    if (constants.scriptScriptPercentScaleDown > 0) {
      spacing.push({
        property: "--math-input-script-floor",
        value: `${constants.scriptScriptPercentScaleDown / 100}`,
        source: "MathConstants.scriptScriptPercentScaleDown",
      });
    }
    const integral = bigOperators.find((b) => b.char === "∫");
    if (integral) {
      const glyph = this.displayVariant(integral.construction).glyph;
      spacing.push({
        property: "--math-integral-upper-shift",
        value: this.em(this.table.italicsCorrection.get(glyph) ?? 0),
        source: "the display integral's italic correction",
      });
      spacing.push(...this.integralLimits(glyph));
    }
    return spacing;
  }

  /**
   * Where an integral's limits go on the display sign, as TeX places
   * scripts: the superscript's baseline superscriptBaselineDropMax below the
   * sign's top, the subscript's subscriptBaselineDropMin below its foot, or
   * further out by the plain shifts. The sign is centred half an x-height up
   * (ADR 0025), and integrals.css lays the limits out in script ems: the
   * upper raised in a line 1.15em tall (base.css's for stacks), the lower in
   * a line 1em tall under it.
   */
  private integralLimits(glyph: number): FontReport["spacing"] {
    const { constants } = this.table;
    const upm = this.upm;
    const scale = constants.scriptPercentScaleDown / 100 || 0.7;
    const os2 = this.font["OS/2"];
    const metrics = os2?.fsSelection?.useTypoMetrics
      ? { ascent: os2.typoAscender, descent: -os2.typoDescender }
      : { ascent: this.font.ascent, descent: -this.font.descent };
    const ascent = metrics.ascent / upm;
    const descent = metrics.descent / upm;
    const axis = (os2?.xHeight ?? this.font.xHeight) / upm / 2;
    const box = this.box(glyph);
    const half = (box.y1 - box.y0) / upm / 2;
    const top = axis + half;
    const foot = half - axis;
    const rise = Math.max(
      constants.superscriptShiftUp / upm,
      top - constants.superscriptBaselineDropMax / upm,
    );
    const drop = Math.max(
      constants.subscriptShiftDown / upm,
      foot + constants.subscriptBaselineDropMin / upm,
    );
    const lineBottom = descent + (1.15 - ascent - descent) / 2;
    const scriptBaseline = (ascent + (1 - ascent - descent) / 2) * scale;
    return [
      {
        property: "--math-integral-upper-raise",
        value: `${round(rise / scale)}em`,
        source:
          "the display integral's height and MathConstants.superscriptBaselineDropMax",
      },
      {
        property: "--math-integral-gap",
        value: `${round(Math.max(0, drop - lineBottom - scriptBaseline) / scale)}em`,
        source:
          "the display integral's depth and MathConstants.subscriptBaselineDropMin",
      },
    ];
  }

  /** The input itself: the font, its name and its spacing numbers. */
  private input(
    spacing: FontReport["spacing"],
    bigOperators: { char: string; construction: GlyphConstruction }[],
  ): string {
    const format = /\.(otf|ttf|woff2?)$/i.exec(this.fontUrl)?.[1].toLowerCase();
    const formats: Record<string, string> = {
      otf: "opentype",
      ttf: "truetype",
      woff: "woff",
      woff2: "woff2",
    };
    const src = `url("${this.fontUrl.replace(/["\\]/g, "\\$&")}")${format ? ` format("${formats[format]}")` : ""}`;
    // The built-in big operators enlarge, narrow and lower a text glyph.
    // Drawn by the font, a sign is its display size on the input's own font
    // size, centred on the math axis.
    const signs: string[] = [];
    if (bigOperators.some((b) => b.char === "∑")) {
      signs.push("--math-sum-size: 1em;", "--math-sum-drop: 0em;");
    }
    const integral = bigOperators.find((b) => b.char === "∫");
    if (integral) {
      // As TeX places scripts on a display integral: the subscript at its
      // advance less its italic correction, past its foot, and the
      // superscript the italic correction further right (the upper shift,
      // with no lean), past its top.
      const glyph = this.displayVariant(integral.construction).glyph;
      const box = this.box(glyph);
      const italic = this.table.italicsCorrection.get(glyph) ?? 0;
      signs.push(
        "--math-integral-size: 1em;",
        "--math-integral-narrow: 1;",
        "--math-integral-drop: 0em;",
        `--math-integral-width: ${this.em(box.x1 - box.x0 - italic)};`,
        "--math-integral-lean: 0em;",
      );
    }
    return [
      `@font-face {`,
      `  font-family: "${this.name}";`,
      `  src: ${src};`,
      `  font-display: swap;`,
      `}`,
      ``,
      `${this.scope} {`,
      `  --math-font: ${this.name};`,
      `  font-family: "${this.name}", math;`,
      ...spacing.map((s) => `  ${s.property}: ${s.value};`),
      ...signs.map((s) => `  ${s}`),
      `}`,
    ].join("\n");
  }

  /** What every mark and sign the font draws shares. */
  private common(
    marks: string[],
    fitted: string[],
    bigOperators: string[],
  ): string {
    const s = this.scope;
    const mark = `${s} .math-mark${is(marks)}`;
    const fit = `${s} .math-mark:not(.math-mark-across)${is(fitted)}`;
    const sign = `${s} :not(.math-mark)${is(bigOperators)}`;
    const rules = [
      `/*
 * A mark the font draws: a size container whose ::before is filled with the
 * text colour and cut out by the font's pieces as mask layers. The input's
 * own drawing inside it is hidden. A mark the input draws as text is sized
 * as a shape is, stretched by its row. Its size across is the font's own,
 * --math-font-mark-size, since a built-in shape sets --math-mark-size on
 * the element itself.
 */
${mark} {
  position: relative;
  contain: size;
  container: math-mark / size;
  align-self: stretch;
  width: var(--math-font-mark-size);
  height: auto;
}

${mark}.math-mark-across {
  justify-self: stretch;
  width: auto;
  height: var(--math-font-mark-size);
}

${mark} > .math-mark-drawing {
  display: none;
}

${mark}::before {
  content: "";
  position: absolute;
  inset: 0;
  background-color: currentColor;
  mask-repeat: no-repeat;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}`,
    ];
    if (fitted.length) {
      rules.push(`/*
 * A mark's width follows its height: clamp(min, slope * height + offset,
 * max), fitted to the font's sizes. aspect-ratio turns the height into the
 * content width, the padding adds the offset, and min-width and max-width
 * clamp it. The pieces keep the widest size's box, centred on the mark.
 */
${fit} {
  box-sizing: content-box;
  align-self: stretch;
  max-height: 10000em;
  width: auto;
  aspect-ratio: var(--math-mark-fit-slope) / 1;
  padding-inline: calc(var(--math-mark-fit-offset) / 2);
  min-width: calc(var(--math-mark-fit-min) - var(--math-mark-fit-offset));
  max-width: calc(var(--math-mark-fit-max) - var(--math-mark-fit-offset));
}

/* Firefox doesn't carry a stretched height through aspect-ratio. */
@supports (-moz-appearance: none) {
  ${fit} {
    align-self: start;
    height: 100%;
  }
}

${fit}::before {
  right: auto;
  left: calc(50% - var(--math-font-mark-size) / 2);
  width: var(--math-font-mark-size);
}`);
    }
    if (bigOperators.length) {
      rules.push(`/*
 * A big operator's sign: the font's display size, drawn on ::before over the
 * sign's text, which stays in the page to be copied.
 */
${sign} {
  white-space: nowrap;
  -webkit-text-fill-color: transparent;
}

${sign}::before {
  content: "";
  display: inline-block;
  background-color: currentColor;
  mask-repeat: no-repeat;
  mask-size: 100% 100%;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}`);
    }
    rules.push(`@media (forced-colors: active) {
  ${mark}::before${bigOperators.length ? `,\n  ${sign}::before` : ""} {
    forced-color-adjust: none;
    background-color: CanvasText;
  }
}`);
    return rules.join("\n\n");
  }

  /**
   * A mark's rules, for `selector`, with each piece drawn by `image`: its
   * description, the rules, and whether its width is fixed.
   */
  private mark(
    mark: Mark,
    selector: string,
    image: (piece: Piece) => string,
  ): { description: string; css: string; fixed: boolean } {
    const { char, lying, construction, turned } = mark;
    // Upright, a size is (across: width, along: height); lying, the other
    // way round. A turned mark's glyphs are upright ones.
    const vertical = !lying || turned;
    const variants = construction.variants.map((v) => {
      const box = this.box(v.glyph);
      const across = vertical ? box.x1 - box.x0 : box.y1 - box.y0;
      return { ...v, box, across };
    });
    const assembly = construction.assembly;
    const parts = (assembly?.parts ?? []).map((p) => ({
      ...p,
      box: this.box(p.glyph),
    }));
    // The assembly's pieces share one range across.
    const a0 = Math.min(...parts.map((p) => (vertical ? p.box.x0 : p.box.y0)));
    const a1 = Math.max(...parts.map((p) => (vertical ? p.box.x1 : p.box.y1)));
    const assemblyAcross = parts.length ? a1 - a0 : 0;
    const size = Math.max(assemblyAcross, ...variants.map((v) => v.across));

    // An upright mark's width follows its height on a line through its
    // smallest and largest sizes, raised so no size is wider than the line
    // at its own height, unless the sizes miss the line by more than 0.1em.
    let fit: { slope: number; offset: number } | null = null;
    if (!lying && variants.length >= 2) {
      const first = variants[0];
      const last = variants[variants.length - 1];
      const slope =
        (last.across - first.across) / (last.advance - first.advance);
      if (slope > 0 && Number.isFinite(slope)) {
        const offset = Math.max(
          ...variants.map((v) => v.across - slope * v.advance),
        );
        const miss = Math.max(
          ...variants.map((v) => slope * v.advance + offset - v.across),
        );
        if (miss <= this.upm / 10) fit = { slope, offset };
      }
    }
    const fixed = !lying && !fit;
    // A radical is pinned to the top right, where its rule starts; every
    // other mark is centred, as wide as it is or not. Its sizes are far
    // apart, and a mark can't grow its line, so a size overflowing it would
    // hang below the radicand: it draws the smallest size at least as tall
    // as the mark, scaled down evenly to fill it exactly.
    const end = !lying && radicals.has(char);

    const description = `${char} (U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")})${lying ? ", lying" : ""}${turned ? ", the upright mark turned" : ""}: ${variants.length} size${variants.length === 1 ? "" : "s"}${parts.length ? `, then an assembly of ${parts.length} pieces` : ""}${fixed ? ", as wide as its widest size" : ""}.`;
    const own = [
      `  --math-font-mark-size: ${this.em(size)};`,
      lying
        ? `  min-width: ${this.em(variants[0].advance)};`
        : `  min-height: ${this.em(variants[0].advance)};`,
    ];
    if (fit) {
      own.push(
        `  --math-mark-fit-slope: ${round(fit.slope)};`,
        `  --math-mark-fit-offset: ${this.em(fit.offset)};`,
        `  --math-mark-fit-min: ${this.em(variants[0].across)};`,
        `  --math-mark-fit-max: ${this.em(size)};`,
      );
    }
    const css = [`${selector} {\n${own.join("\n")}\n}`];

    // How far, as a share of the mark's length, the size it picks can
    // overflow it: the base size on a mark its min-length long, and each
    // larger size on a mark just past the size before it over 0.9, where
    // sizes far apart overflow by half again. A radical never overflows.
    const lengthOf = (v: (typeof variants)[number]) =>
      vertical ? v.box.y1 - v.box.y0 : v.box.x1 - v.box.x0;
    const overflow = end
      ? 0
      : Math.max(
          0,
          ...variants.map((v, i) =>
            i === 0
              ? lengthOf(v) / v.advance - 1
              : lengthOf(v) / (variants[i - 1]!.advance / sizeFactor) - 1,
          ),
        );

    // The pieces' position across the mark: centred, or at its end.
    const acrossAt = lying ? "50%" : end ? "100%" : "50%";
    const drawing = `${selector}::before`;
    // A size is drawn whole, at its natural size: its ink along the mark,
    // which can reach past the advance the font measures it by.
    const drawVariant = (v: (typeof variants)[number]) => {
      const { box } = v;
      const piece: Piece = {
        box,
        x: box.x0,
        width: box.x1 - box.x0,
        y: box.y0,
        height: box.y1 - box.y0,
        turned,
      };
      const along = vertical ? box.y1 - box.y0 : box.x1 - box.x0;
      if (end) {
        // Never scaled up: a mark taller than the largest size, in a font
        // with no assembly, gets that size whole.
        return [
          `mask-image: ${image(piece)};`,
          `mask-size: auto min(100%, ${this.em(along)});`,
          "mask-position: 100% 0;",
        ];
      }
      const sizes = lying
        ? `${this.em(along)} ${this.em(v.across)}`
        : `${this.em(v.across)} ${this.em(along)}`;
      // A size longer than the mark overflows it, and a mask clips to its
      // box, so the box reaches past the mark as far as any size does:
      // half of that each way.
      const half = `-${Math.ceil(overflow * 50) + 1}%;`;
      const reach = lying
        ? [`left: ${half}`, `right: ${half}`]
        : [`top: ${half}`, `bottom: ${half}`];
      return [
        ...reach,
        `mask-image: ${image(piece)};`,
        `mask-size: ${sizes};`,
        "mask-position: 50% 50%;",
      ];
    };

    let base: string[];
    if (parts.length) {
      // Along the mark from its start: top to bottom upright (the font's
      // parts run bottom to top), left to right lying.
      const ordered = lying ? parts : [...parts].reverse();
      const extenders = ordered.filter((p) => p.extender).length;
      const fixedLength = ordered
        .filter((p) => !p.extender)
        .reduce((sum, p) => sum + p.fullAdvance, 0);
      const overlap = this.table.minConnectorOverlap;
      const images: string[] = [];
      const sizes: string[] = [];
      const positions: string[] = [];
      let fixedBefore = 0;
      let extendersBefore = 0;
      for (const part of ordered) {
        const along = vertical ? part.box.y0 : part.box.x0;
        const piece: Piece = vertical
          ? {
              box: part.box,
              x: a0,
              width: assemblyAcross,
              y: along,
              height: part.fullAdvance,
              turned,
              stretched: part.extender,
            }
          : {
              box: part.box,
              x: along,
              width: part.fullAdvance,
              y: a0,
              height: assemblyAcross,
              turned: false,
              stretched: part.extender,
            };
        images.push(image(piece));
        // A part's offset from the start is fixedBefore + extendersBefore *
        // (L - fixedLength) / extenders, for the mark's length L; each
        // extender also reaches `overlap` under both its neighbours. A
        // percentage position p places a layer at p * (L - its length).
        const share = extenders ? extendersBefore / extenders : 0;
        let length: string;
        let position: string;
        if (part.extender) {
          length = `max(0px, (100% - ${this.em(fixedLength)}) / ${extenders} + ${this.em(2 * overlap)})`;
          const p = extenders > 1 ? extendersBefore / (extenders - 1) : 0;
          const c =
            fixedBefore -
            share * fixedLength -
            overlap -
            p * (fixedLength / extenders - 2 * overlap);
          position = offset(p, this.em(c));
          extendersBefore += 1;
        } else {
          length = this.em(part.fullAdvance);
          const c =
            fixedBefore - share * fixedLength + share * part.fullAdvance;
          position = offset(share, this.em(c));
          fixedBefore += part.fullAdvance;
        }
        const across = this.em(assemblyAcross);
        sizes.push(lying ? `${length} ${across}` : `${across} ${length}`);
        positions.push(
          lying ? `${position} ${acrossAt}` : `${acrossAt} ${position}`,
        );
      }
      base = [
        `mask-image:\n    ${images.join(",\n    ")};`,
        `mask-size: ${sizes.join(", ")};`,
        `mask-position: ${positions.join(", ")};`,
      ];
    } else {
      base = drawVariant(variants[variants.length - 1]);
    }
    css.push(`${drawing} {\n${base.map((line) => `  ${line}`).join("\n")}\n}`);

    // Each size draws the marks it's at least 90% of, or a radical's the
    // marks it's at least as tall as. Largest first, so a smaller size's
    // later rule wins; without an assembly, the largest size draws every
    // mark above that too.
    const dimension = lying ? "width" : "height";
    const queried = parts.length ? variants : variants.slice(0, -1);
    for (const v of [...queried].reverse()) {
      // The base size also draws a radical its min-height tall, its advance.
      const reaches = !end
        ? v.advance / sizeFactor
        : v === variants[0]
          ? Math.max(lengthOf(v), v.advance)
          : lengthOf(v);
      css.push(
        `@container math-mark (${dimension} <= ${this.em(reaches)}) {\n  ${drawing} {\n${drawVariant(
          v,
        )
          .map((line) => `    ${line}`)
          .join("\n")}\n  }\n}`,
      );
    }
    return { description, css: css.join("\n\n"), fixed };
  }

  /** The variant a big operator takes in display style, as TeX picks it. */
  private displayVariant(construction: GlyphConstruction) {
    const min = this.table.constants.displayOperatorMinHeight;
    const { variants } = construction;
    return (
      variants.find((v) => v.advance >= min) ?? variants[variants.length - 1]
    );
  }

  private bigOperator(char: string, construction: GlyphConstruction): string {
    const variant = this.displayVariant(construction);
    const box = this.box(variant.glyph);
    const width = box.x1 - box.x0;
    const height = box.y1 - box.y0;
    const selector = `${this.scope} :not(.math-mark)[data-char="${cssString(char)}"]`;
    const piece: Piece = {
      box,
      x: box.x0,
      width,
      y: box.y0,
      height,
      turned: false,
    };
    return [
      `/* ${char}: the display size, ${this.em(height)} tall. */`,
      `${selector} {\n  width: ${this.em(width)};\n}`,
      `${selector}::before {`,
      `  width: ${this.em(width)};`,
      `  height: ${this.em(height)};`,
      `  margin-inline-end: ${this.em(-width)};`,
      `  vertical-align: calc(0.5ex - ${this.em(height / 2)});`,
      `  mask-image: ${this.uri(piece)};`,
      `}`,
    ].join("\n");
  }

  private box(glyph: number): Box {
    let box = this.boxes.get(glyph);
    if (!box) {
      const g = this.font.getGlyph(glyph);
      const { bbox } = g;
      const ink = Number.isFinite(bbox.minX) && Number.isFinite(bbox.minY);
      box = {
        commands: g.path.commands,
        x0: Math.min(0, ink ? bbox.minX : 0),
        x1: Math.max(g.advanceWidth, ink ? bbox.maxX : 0),
        y0: ink ? bbox.minY : 0,
        y1: ink ? bbox.maxY : 0,
      };
      this.boxes.set(glyph, box);
    }
    return box;
  }

  /**
   * A piece as an SVG data URI, the size of its layer. Upright, the font's
   * y up is flipped to the screen's y down. Turned, the glyph is transposed:
   * its y runs left to right and its x top to bottom. Every layer but an
   * extender's keeps the piece's proportions, so only an extender needs
   * `preserveAspectRatio` to stretch.
   */
  private uri(piece: Piece): string {
    const { box, x, width, y, height, turned } = piece;
    const stretch = piece.stretched ? ' preserveAspectRatio="none"' : "";
    const svg = turned
      ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${y} ${x} ${height} ${width}"${stretch}><path d="${pathData(box.commands, (px, py) => [py, px])}"/></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${-(y + height)} ${width} ${height}"${stretch}><path d="${pathData(box.commands, (px, py) => [px, -py])}"/></svg>`;
    return dataUri(svg);
  }

  private em(units: number): string {
    return `${round(units / this.upm)}em`;
  }
}

/** A position along a mark: p of (its length minus the layer's) plus c. */
function offset(p: number, c: string): string {
  if (p === 0) return c;
  const percent = `${round(p * 100)}%`;
  if (c === "0em") return percent;
  return c.startsWith("-")
    ? `calc(${percent} - ${c.slice(1)})`
    : `calc(${percent} + ${c})`;
}

function round(n: number): number {
  const r = +n.toFixed(4);
  return r === 0 ? 0 : r;
}

/**
 * An outline as compact SVG path data, each point mapped by `map` (to flip
 * or turn it, so the path needs no transform): relative commands after the
 * first move, `h` and `v` for straight lines, a repeated command's letter
 * left out, and no separators an SVG parser doesn't need.
 */
function pathData(
  commands: PathCommand[],
  map: (x: number, y: number) => [number, number],
): string {
  const tokens: string[] = [];
  let last = "";
  const emit = (letter: string, ...numbers: number[]) => {
    if (letter !== last || letter === "m" || letter === "M")
      tokens.push(letter);
    last = letter;
    for (const n of numbers) tokens.push(`${round(n)}`);
  };
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  for (const { command, args } of commands) {
    const points: [number, number][] = [];
    for (let i = 0; i + 1 < args.length; i += 2) {
      points.push(map(args[i]!, args[i + 1]!));
    }
    const relative = points.flatMap(([px, py]) => [px - cx, py - cy]);
    const end = points.at(-1);
    switch (command) {
      case "moveTo":
        if (tokens.length) emit("m", ...relative);
        else emit("M", ...points[0]!);
        [startX, startY] = end!;
        break;
      case "lineTo": {
        const [dx, dy] = relative as [number, number];
        if (dy === 0) emit("h", dx);
        else if (dx === 0) emit("v", dy);
        else emit("l", dx, dy);
        break;
      }
      case "quadraticCurveTo":
        emit("q", ...relative);
        break;
      case "bezierCurveTo":
        emit("c", ...relative);
        break;
      case "closePath":
        emit("z");
        [cx, cy] = [startX, startY];
        continue;
    }
    [cx, cy] = end!;
  }
  // A space only between two numbers, and none before a minus sign.
  return tokens.reduce(
    (d, token) =>
      d && /[\d.]$/.test(d) && /^[\d.]/.test(token)
        ? `${d} ${token}`
        : d + token,
    "",
  );
}

/** An SVG as a URL-escaped data URI, which is smaller than base64. */
function dataUri(svg: string): string {
  const escaped = svg
    .replace(/"/g, "'")
    .replace(/%/g, "%25")
    .replace(/#/g, "%23")
    .replace(/</g, "%3C")
    .replace(/>/g, "%3E");
  return `url("data:image/svg+xml,${escaped}")`;
}

/** A selector for the elements named by any of `chars`. */
function is(chars: string[]): string {
  const named = chars.map((c) => `[data-char="${cssString(c)}"]`);
  return named.length === 1 ? named[0]! : `:is(${named.join(", ")})`;
}

/**
 * What a piece draws, to tell marks drawn alike apart: its region and its
 * outline's points and commands, in any order, so that two glyphs drawn
 * alike from different starting points match. Mirrored, the points are
 * flipped across the mark, within the region.
 */
function pieceKey(piece: Piece, mirrored: boolean, mark: Mark): string {
  const { box, x, width, y, height, turned } = piece;
  // Across an upright or a turned mark is the glyph's x; across a lying
  // one, its y.
  const acrossX = !mark.lying || mark.turned;
  const points: string[] = [];
  const commands: string[] = [];
  for (const { command, args } of box.commands) {
    commands.push(command);
    for (let i = 0; i + 1 < args.length; i += 2) {
      let px = args[i]!;
      let py = args[i + 1]!;
      // Relative to the region, which the drawing doesn't depend on.
      px -= x;
      py -= y;
      if (mirrored && acrossX) px = width - px;
      if (mirrored && !acrossX) py = height - py;
      points.push(`${px},${py}`);
    }
  }
  return `[${width} ${height} ${turned} ${commands.sort().join(" ")} ${points.sort().join(" ")}]`;
}

/** A character inside a CSS string in double quotes. */
function cssString(char: string): string {
  return char.replace(/["\\]/g, "\\$&");
}
