// The font stylesheet generator (ADR 0033): reads a math font's MATH table
// and glyph outlines once, in Node, and writes the stylesheet that fits an
// input to the font. Never imported by the input's browser code.
import { create, type Font, type PathCommand } from "fontkitten";
import { markCharacters, type MarkCharacter } from "../drawing.js";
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
   * `data-bamboo-font`. Letters, digits and hyphens, such as `stix-two`.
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
  /**
   * Whether letters are drawn with the font's own math italics. Without any,
   * or with ones drawn like its upright letters, they're those slanted.
   */
  italics: boolean;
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
 * The lying mark characters the input knows that are an upright one turned,
 * for fonts with no horizontal drawing of them.
 */
const turnedMarks = {
  "⏞": "{",
  "⏟": "}",
  "⎴": "[",
  "⎵": "]",
  "⏜": "(",
  "⏝": ")",
} satisfies Partial<Record<MarkCharacter, MarkCharacter>>;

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

/**
 * Where the letters the input draws italic have their math italics: each
 * run's first letter, its last, and the first's italic. `h` is the one letter
 * out of its run, since its italic is the Planck constant.
 */
const italicRuns: readonly [first: string, last: string, italic: number][] = [
  ["A", "Z", 0x1d434],
  ["a", "g", 0x1d44e],
  ["h", "h", 0x210e],
  ["i", "z", 0x1d456],
  ["α", "ω", 0x1d6fc],
  ["ϵ", "ϵ", 0x1d716],
  ["ϑ", "ϑ", 0x1d717],
  ["ϰ", "ϰ", 0x1d718],
  ["ϕ", "ϕ", 0x1d719],
  ["ϱ", "ϱ", 0x1d71a],
  ["ϖ", "ϖ", 0x1d71b],
];

/**
 * The math italics of {@link italicRuns}, and of the dotless `ı` and `ȷ`,
 * as a CSS `unicode-range`.
 */
const italicRange = "U+210E, U+1D434-1D467, U+1D6A4-1D6A5, U+1D6FC-1D71B";

const radicals = new Set(["√", "∛", "∜"]);

/**
 * How short a drawn size may be next to the mark, as TeX's
 * `\delimiterfactor` has it: the smallest size at least 90% of its height.
 */
const sizeFactor = 0.9;

/** How tall, in em, a bracket's mark is around a line of text (base.css). */
const lineMark = 0.89;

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
    `Italic letters: ${report.italics ? "the font's own" : "its upright ones, slanted"}`,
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
  /** The ink's left. */
  inkX0: number;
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
  /** Stretched along the mark, out of its own proportions: an extender. */
  stretched?: boolean;
}

/**
 * A mark drawn by the font: upright, from its vertical construction, or
 * lying across a stack, from its horizontal one.
 */
interface Mark {
  char: string;
  lying: boolean;
  construction: GlyphConstruction;
}

/**
 * The selectors a group of marks drawn alike is written for. Its marks are
 * drawn natively, as its construction runs, and turned a quarter turn the
 * other way, upright or lying, for characters the font has no drawing of
 * that way.
 */
/** A radical's declarations for its corner: its bar's, and its sign's. */
interface Corner {
  bar: string[];
  sign: string[];
}

interface MarkSelectors {
  /** The marks drawn natively. */
  native: string;
  /** The marks drawn turned, or "" for none. */
  turned: string;
  /**
   * The marks either way, when the same characters are drawn natively and
   * turned: a shorter selector for the rules both share. Else "".
   */
  either: string;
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
    this.scope = `[data-bamboo][data-bamboo-font="${name}"]`;
  }

  /** The upright marks named by any of `chars`. */
  private upright(chars: string[]): string {
    return `${this.scope} .bamboo-mark:not(.bamboo-mark-across)${is(chars)}`;
  }

  /** The marks named by any of `chars` lying across a stack. */
  private lying(chars: string[]): string {
    return `${this.scope} .bamboo-mark.bamboo-mark-across${is(chars)}`;
  }

  write(): FontStylesheet {
    const { table } = this;
    const chars = this.characters();
    const charOf = (glyph: number) => chars.get(glyph);

    const marks: Mark[] = [];
    const bigOperators: { char: string; construction: GlyphConstruction }[] =
      [];
    const vertical = new Set<string>();
    for (const [glyph, construction] of table.vertical) {
      const char = charOf(glyph);
      if (char === undefined || construction.variants.length === 0) continue;
      if (isBigOperator(char.codePointAt(0)!)) {
        bigOperators.push({ char, construction });
      } else {
        vertical.add(char);
        marks.push({ char, lying: false, construction });
      }
    }
    const horizontal = new Set<string>();
    for (const [glyph, construction] of table.horizontal) {
      const char = charOf(glyph);
      if (char === undefined || construction.variants.length === 0) continue;
      horizontal.add(char);
      marks.push({ char, lying: true, construction });
    }

    // Marks drawn alike share their rules: the same pieces, or the mirror
    // image across the mark of an earlier mark's, such as `)` of `(`, which
    // draws that mark's pieces flipped.
    const groups: { leader: Mark; same: Mark[]; flipped: Mark[] }[] = [];
    const byDrawing = new Map<string, (typeof groups)[number]>();
    for (const mark of marks) {
      const key = (flip: boolean) =>
        `${mark.lying}\n` +
        this.mark(mark, { native: "", turned: "", either: "" }, (piece) =>
          pieceKey(piece, flip, mark),
        ).css;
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

    // Every character is drawn both ways: a lying mark with no horizontal
    // drawing is its upright one turned, and an upright mark with no
    // vertical drawing its lying one turned. A lying mark named for an
    // upright one turned, such as ⏞ for {, with no drawing of its own, is
    // drawn as that upright one: turned lying, and as it is upright.
    const named = (char: string) => [
      char,
      ...Object.entries(turnedMarks)
        .filter(([lyingChar, uprightChar]) => {
          if (uprightChar !== char) return false;
          return !horizontal.has(lyingChar) && !vertical.has(lyingChar);
        })
        .map(([lyingChar]) => lyingChar),
    ];
    const drawn = new Set<string>();
    const turnedUp: string[] = [];
    const turnedLying: string[] = [];
    const fixedWidthMarks: string[] = [];
    const fitted: string[] = [];
    const markRules = groups.map(({ leader, same, flipped }) => {
      const { lying } = leader;
      const native = (list: Mark[]) =>
        list.flatMap((m) => (lying ? [m.char] : named(m.char)));
      const nativeSame = native(same);
      const nativeFlipped = native(flipped);
      const other = lying ? vertical : horizontal;
      const turnedSame = nativeSame.filter((c) => !other.has(c));
      const turnedFlipped = nativeFlipped.filter((c) => !other.has(c));
      const natives = [...nativeSame, ...nativeFlipped];
      const turned = [...turnedSame, ...turnedFlipped];
      for (const char of natives) drawn.add(char);
      (lying ? turnedUp : turnedLying).push(...turned);
      const drawNative = lying
        ? (list: string[]) => this.lying(list)
        : (list: string[]) => this.upright(list);
      const drawTurned = lying
        ? (list: string[]) => this.upright(list)
        : (list: string[]) => this.lying(list);
      const { description, css, fixed } = this.mark(
        leader,
        {
          native: drawNative(natives),
          turned: turned.length ? drawTurned(turned) : "",
          either:
            turned.join(" ") === natives.join(" ")
              ? `${this.scope} .bamboo-mark${is(natives)}`
              : "",
        },
        (piece) => this.uri(piece),
      );
      if (!lying) (fixed ? fixedWidthMarks : fitted).push(...natives);
      const comments = [
        description,
        ...(nativeSame.length > 1
          ? [`Drawn the same: ${nativeSame.slice(1).join(" ")}.`]
          : []),
        ...(nativeFlipped.length
          ? [`Drawn mirrored: ${nativeFlipped.join(" ")}.`]
          : []),
      ];
      const flips: string[] = [];
      if (nativeFlipped.length) {
        flips.push(
          `${drawNative(nativeFlipped)}::before {\n  transform: ${lying ? "scaleY(-1)" : "scaleX(-1)"};\n}`,
        );
      }
      if (turnedFlipped.length) {
        flips.push(
          `${drawTurned(turnedFlipped)}::before {\n  transform: ${turn(lying)} ${lying ? "scaleY(-1)" : "scaleX(-1)"};\n}`,
        );
      }
      return [`/* ${comments.join(" ")} */`, css, ...flips].join("\n\n");
    });
    const operatorRules = bigOperators.map(({ char, construction }) =>
      this.bigOperator(char, construction),
    );
    const fallbackMarks = markCharacters.filter((char) => !drawn.has(char));

    const spacing = this.spacing(bigOperators);
    const italics = this.hasItalics();
    const licence = this.licence();
    const stylesheet = [
      licence,
      this.input(spacing, bigOperators, italics),
      this.common(
        {
          all: [...drawn],
          upright: [...fitted, ...fixedWidthMarks],
          turnedUp,
          turnedLying,
        },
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
        marks: [...drawn],
        bigOperators: bigOperators.map((b) => b.char),
        fallbackMarks,
        fixedWidthMarks,
        italics,
        spacing,
      },
    };
  }

  /**
   * Whether the font has a math italic for every letter it has upright, each
   * drawn differently. Euler Math's are its upright letters again.
   */
  private hasItalics(): boolean {
    const outline = (codePoint: number) =>
      pathData(
        this.box(this.font.glyphForCodePoint(codePoint).id).commands,
        (x, y) => [x, y],
      );
    return italicRuns.every(([first, last, italic]) => {
      const start = first.codePointAt(0)!;
      for (let i = 0; i <= last.codePointAt(0)! - start; i++) {
        if (!this.font.hasGlyphForCodePoint(start + i)) continue;
        if (!this.font.hasGlyphForCodePoint(italic + i)) return false;
        if (outline(start + i) === outline(italic + i)) return false;
      }
      return true;
    });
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
        property: "--bamboo-mark-thickness",
        value: `max(1px, ${this.em(constants.fractionRuleThickness)})`,
        source: "MathConstants.fractionRuleThickness",
      });
    }
    if (constants.scriptPercentScaleDown > 0) {
      spacing.push({
        property: "--bamboo-script-scale",
        value: `${constants.scriptPercentScaleDown / 100}`,
        source: "MathConstants.scriptPercentScaleDown",
      });
    }
    if (constants.scriptScriptPercentScaleDown > 0) {
      spacing.push({
        property: "--bamboo-script-floor",
        value: `${constants.scriptScriptPercentScaleDown / 100}`,
        source: "MathConstants.scriptScriptPercentScaleDown",
      });
    }
    const integral = bigOperators.find((b) => b.char === "∫");
    if (integral) {
      const glyph = this.displayVariant(integral.construction).glyph;
      spacing.push({
        property: "--bamboo-integral-upper-shift",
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
        property: "--bamboo-integral-upper-raise",
        value: `${round(rise / scale)}em`,
        source:
          "the display integral's height and MathConstants.superscriptBaselineDropMax",
      },
      {
        property: "--bamboo-integral-gap",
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
    italics: boolean,
  ): string {
    const format = /\.(otf|ttf|woff2?)$/i.exec(this.fontUrl)?.[1].toLowerCase();
    const formats: Record<string, string> = {
      otf: "opentype",
      ttf: "truetype",
      woff: "woff",
      woff2: "woff2",
    };
    const src = `url("${this.fontUrl.replace(/["\\]/g, "\\$&")}")${format ? ` format("${formats[format]}")` : ""}`;
    // Drawn by the font, a sign is its display size on the input's own font
    // size, centred on the math axis, in place of the built-in drawing.
    const signs: string[] = [];
    if (bigOperators.some((b) => b.char === "∑")) {
      signs.push("--bamboo-sum-size: 1em;", "--bamboo-sum-drop: 0em;");
    }
    if (bigOperators.some((b) => b.char === "∏")) {
      signs.push("--bamboo-product-size: 1em;", "--bamboo-product-drop: 0em;");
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
        "--bamboo-integral-size: 1em;",
        "--bamboo-integral-narrow: 1;",
        "--bamboo-integral-drop: 0em;",
        `--bamboo-integral-width: ${this.em(box.x1 - box.x0 - italic)};`,
        "--bamboo-integral-lean: 0em;",
      );
    }
    return [
      `@font-face {`,
      `  font-family: "${this.name}";`,
      `  src: ${src};`,
      `  font-display: swap;`,
      `}`,
      ``,
      ...(italics
        ? [
            `/*`,
            ` * The font's math italics, as an italic face of their own, so a letter`,
            ` * turned into one isn't slanted again. A letter with none, such as é, or`,
            ` * any letter in a browser without \`math-auto\`, is the upright one slanted.`,
            ` */`,
            `@font-face {`,
            `  font-family: "${this.name}-italic";`,
            `  src: ${src};`,
            `  font-style: italic;`,
            `  font-display: swap;`,
            `  unicode-range: ${italicRange};`,
            `}`,
            ``,
          ]
        : []),
      `${this.scope} {`,
      `  --bamboo-font: ${this.name};`,
      `  font-family: ${italics ? `"${this.name}-italic", ` : ""}"${this.name}", math;`,
      ...(italics ? [`  --bamboo-letter-transform: math-auto;`] : []),
      ...spacing.map((s) => `  ${s.property}: ${s.value};`),
      ...signs.map((s) => `  ${s}`),
      `}`,
    ].join("\n");
  }

  /** What every mark and sign the font draws shares. */
  private common(
    marks: {
      all: string[];
      /** The marks drawn upright as the font draws them, not turned. */
      upright: string[];
      turnedUp: string[];
      turnedLying: string[];
    },
    fitted: string[],
    bigOperators: string[],
  ): string {
    const s = this.scope;
    const mark = `${s} .bamboo-mark${is(marks.all)}`;
    const fit = this.upright(fitted);
    const sign = `${s} :not(.bamboo-mark)${is(bigOperators)}`;
    const reach = "var(--bamboo-font-mark-reach, 0)";
    const rules = [
      `/*
 * A mark the font draws: a size container whose ::before is filled with the
 * text colour and cut out by the font's pieces as mask layers. A mark the
 * input draws as text is sized as a shape is, stretched by its row. Its size across is the font's own,
 * --bamboo-font-mark-size, since a built-in shape sets --bamboo-mark-size on
 * the element itself, and it's at least --bamboo-font-mark-min long.
 */
${mark} {
  position: relative;
  contain: size;
  container: bamboo-mark / size;
  align-self: stretch;
  width: var(--bamboo-font-mark-size);
  height: auto;
  min-height: var(--bamboo-font-mark-min);
}

${mark}.bamboo-mark-across {
  justify-self: stretch;
  width: auto;
  height: var(--bamboo-font-mark-size);
  min-width: var(--bamboo-font-mark-min);
  min-height: 0;
}

${mark} > .bamboo-mark-drawing {
  display: none;
}

/*
 * The ::before is the mark's box, but a size can be longer than the mark, as
 * TeX picks it, and a little wider. A box reaching past the mark would count
 * toward the input's scrollable overflow and let it scroll, so the colour
 * reaches past it as a spread shadow, which is only ink, and the mask isn't
 * clipped to the box. A size is centred unless its mark says otherwise.
 */
${mark}::before {
  content: "";
  position: absolute;
  inset: 0;
  background-color: currentColor;
  box-shadow: 0 0 0 calc(max(50cqw, 50cqh) + var(--bamboo-font-mark-size))
    currentColor;
  mask-repeat: no-repeat;
  mask-position: 50% 50%;
  mask-clip: no-clip;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}`,
    ];
    // Before it's turned, the drawing is as the font draws it: as wide as
    // the mark is tall, and as tall as the mark is wide.
    if (marks.turnedLying.length) {
      rules.push(`/*
 * A lying mark the font has no horizontal drawing of: its upright drawing
 * turned a quarter turn clockwise, as a built-in shape turns, so a start
 * mark opens down onto what follows it.
 */
${this.lying(marks.turnedLying)}::before {
  inset: 50% auto auto 50%;
  width: 100cqh;
  height: 100cqw;
  transform: ${turn(false)};
}`);
    }
    if (marks.turnedUp.length) {
      rules.push(`/*
 * An upright mark the font has no vertical drawing of: its lying drawing
 * turned back a quarter turn, so a mark that opens down opens right.
 */
${this.upright(marks.turnedUp)}::before {
  inset: 50% auto auto 50%;
  width: 100cqh;
  height: 100cqw;
  transform: ${turn(true)};
}`);
    }
    if (fitted.length) {
      rules.push(`/*
 * A mark's width is clamp(min, slope * height + offset, max), fitted to the
 * font's sizes, where max is --bamboo-font-mark-size. aspect-ratio turns the height into the content
 * width, the padding adds the offset, and min-width and max-width clamp it.
 * The pieces are centred, and can be a little wider.
 */
${fit} {
  box-sizing: content-box;
  align-self: stretch;
  max-height: 10000em;
  width: auto;
  aspect-ratio: var(--bamboo-mark-fit-slope) / 1;
  padding-inline: calc(var(--bamboo-mark-fit-offset) / 2);
  min-width: calc(var(--bamboo-mark-fit-min) - var(--bamboo-mark-fit-offset));
  max-width: calc(var(--bamboo-font-mark-size) - var(--bamboo-mark-fit-offset));
}

/* Firefox doesn't carry a stretched height through aspect-ratio. */
@supports (-moz-appearance: none) {
  ${fit} {
    align-self: start;
    height: 100%;
  }
}`);
    }
    // After the rules above, which it overrides.
    const turnedUp = marks.turnedUp.length
      ? `

  ${this.upright(marks.turnedUp)}::before {
    width: calc(100cqh * (1 + 2 * ${reach}));
  }`
      : "";
    rules.push(`/*
 * WebKit, which has no overflow-clip-margin, clips a mask to its box whatever
 * mask-clip says. So an upright mark's box reaches past its ends by
 * --bamboo-font-mark-reach, a share of its length, and the input's contents
 * clip that, so it isn't scrollable. The little ink past its sides is clipped.
 */
@supports not (overflow-clip-margin: 0px) {
  ${s} [data-root] {
    overflow-y: clip;
  }

  ${this.upright(marks.upright)}::before {
    inset: calc(-100% * ${reach}) 0;
  }${turnedUp}
}`);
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
    rules.push(`/* Around a line of text, paired brackets are text (base.css). */
@container bamboo-mark (height <= 1.2em) {
  ${s} .bamboo-mark.bamboo-paired::before {
    content: none;
  }

  ${s} .bamboo-mark.bamboo-paired > .bamboo-mark-drawing {
    display: block;
    text-align: center;
  }
}`);
    // Forced colours replace background colours, and a sign's text fill
    // colour, which would draw its text over the font's drawing.
    rules.push(`@media (forced-colors: active) {
  ${mark}::before${bigOperators.length ? `,\n  ${sign}::before` : ""} {
    forced-color-adjust: none;
    color: CanvasText;
    background-color: CanvasText;
  }${
    bigOperators.length
      ? `

  ${sign} {
    forced-color-adjust: none;
  }`
      : ""
  }
}`);
    return rules.join("\n\n");
  }

  /**
   * A mark's rules, for its `selectors`, with each piece drawn by `image`:
   * its description, the rules, and whether its width is fixed.
   */
  private mark(
    mark: Mark,
    selectors: MarkSelectors,
    image: (piece: Piece) => string,
  ): { description: string; css: string; fixed: boolean } {
    const { char, lying, construction } = mark;
    const { native, turned, either } = selectors;
    // A radical is pinned to the top right, where its rule starts; every
    // other mark is centred, as wide as it is or not. Its sizes are far
    // apart, and a mark can't grow its line, so a size overflowing it would
    // hang below the radicand: it draws the smallest size at least as tall
    // as the mark, scaled down evenly to fill it exactly. Its pieces start
    // at their ink, so its mark starts where its sign does.
    const end = !lying && radicals.has(char);
    const boxOf = (glyph: number) => {
      const box = this.box(glyph);
      return end ? { ...box, x0: box.inkX0 } : box;
    };
    // Upright, a size is (across: width, along: height); lying, the other
    // way round.
    const variants = construction.variants.map((v) => {
      const box = boxOf(v.glyph);
      const across = lying ? box.y1 - box.y0 : box.x1 - box.x0;
      return { ...v, box, across };
    });
    const assembly = construction.assembly;
    const parts = (assembly?.parts ?? []).map((p) => ({
      ...p,
      box: boxOf(p.glyph),
    }));
    // The assembly's pieces share one range across.
    const a0 = Math.min(...parts.map((p) => (lying ? p.box.y0 : p.box.x0)));
    const a1 = Math.max(...parts.map((p) => (lying ? p.box.y1 : p.box.x1)));
    const assemblyAcross = parts.length ? a1 - a0 : 0;
    const size = Math.max(assemblyAcross, ...variants.map((v) => v.across));

    const lengthOf = (v: (typeof variants)[number]) =>
      lying ? v.box.x1 - v.box.x0 : v.box.y1 - v.box.y0;

    // An upright mark's width follows its height on a line through its
    // smallest and largest sizes, raised so no size is wider than the line
    // at its own height. Where that would make some size more than 0.1em too
    // wide, the line starts from the smallest size around a line of text
    // instead, as steep as the larger ones need, so that the smallest, the
    // commonest, is never wide.
    let fit: { slope: number; offset: number } | null = null;
    if (end && variants.length >= 2) {
      // A radical's scaled size is as wide as a size at its full height,
      // and narrower between, by the share it's scaled down. A size just
      // past the one below it is scaled down most, so the radical's widths
      // jump down at each new size, and no line follows them closely. Its
      // line runs through its base size, on a mark its min-height tall, as
      // a radical around one line of text is, and is as steep as any larger
      // size, or the assembly past them, needs, so none is wider than it.
      const first = variants[0];
      const h0 = first.advance;
      const points = variants
        .slice(1)
        .map((v) => ({ h: lengthOf(v), w: v.across }));
      if (parts.length) {
        const last = variants[variants.length - 1];
        points.push({ h: lengthOf(last), w: assemblyAcross });
      }
      const slope = Math.max(
        ...points.map((p) => (p.w - first.across) / (p.h - h0)),
      );
      if (slope > 0 && Number.isFinite(slope)) {
        fit = { slope, offset: first.across - slope * h0 };
      }
    } else if (!lying && variants.length >= 2) {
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
        // The mark is narrowest up to a line of text's height, `line`. Were
        // it still narrowest any taller, its min-width would make it that
        // tall, through its aspect-ratio.
        const line = lineMark * this.upm;
        const narrowestTo = (steepness: number) =>
          first.across - steepness * line;
        if (miss <= this.upm / 10) {
          fit = { slope, offset: Math.max(offset, narrowestTo(slope)) };
        } else {
          // No steeper than from nothing, since padding can't be negative.
          const steepest = Math.min(
            first.across / line,
            Math.max(
              ...variants
                .filter((v) => v.advance > line)
                .map((v) => (v.across - first.across) / (v.advance - line)),
            ),
          );
          if (steepest > 0) {
            fit = { slope: steepest, offset: narrowestTo(steepest) };
          }
        }
      }
    }
    const fixed = !lying && !fit;

    // How far, as a share of the mark's length, the size it picks can
    // overflow it: the base size on a mark its min-length long, and each
    // larger size on a mark just past the size before it over 0.9, where
    // sizes far apart overflow by half again. A radical never overflows.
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

    const description = `${char} (U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")})${lying ? ", lying" : ""}: ${variants.length} size${variants.length === 1 ? "" : "s"}${parts.length ? `, then an assembly of ${parts.length} pieces` : ""}${fixed ? ", as wide as its widest size" : ""}.`;
    const own = [
      `--bamboo-font-mark-size: ${this.em(size)};`,
      `--bamboo-font-mark-min: ${this.em(variants[0].advance)};`,
    ];
    // Half the furthest any size reaches past the mark, each way.
    if (!end) {
      own.push(
        `--bamboo-font-mark-reach: ${(Math.ceil(overflow * 50) + 1) / 100};`,
      );
    }
    if (fit) {
      own.push(
        `--bamboo-mark-fit-slope: ${round(fit.slope)};`,
        `--bamboo-mark-fit-offset: ${this.em(fit.offset)};`,
        `--bamboo-mark-fit-min: ${this.em(variants[0].across)};`,
      );
    }
    const block = (list: string[], lines: string[], indent = "") =>
      `${indent}${list.join(`,\n${indent}`)} {\n${lines
        .map((line) => `${indent}  ${line}`)
        .join("\n")}\n${indent}}`;
    const marks = either ? [either] : [native, turned].filter(Boolean);
    // The drawing, native and turned.
    const drawings = marks.map((s) => `${s}::before`);
    const css = [block(marks, own)];
    if (end) css.push(block(drawings, ["mask-position: 100% 0;"]));
    // Where the √ meets its bar, for radicals.css, which draws the corner. A
    // turned one is left as the font draws it, and so are ∛ and ∜, which the
    // input never draws with a bar.
    const cornered = native && end && char === "√";
    // Where a drawing's corner is, `scaled` as the drawing is.
    const corner = (
      box: Box,
      right: number,
      scaled: (units: number) => string,
    ): Corner => {
      const { reach, arm } = this.corner(box, right);
      return {
        bar: [`--bamboo-radical-bar-reach: ${scaled(reach)};`],
        sign: arm ? [`--bamboo-radical-arm: ${scaled(arm)};`] : [],
      };
    };
    const variantCorner = (v: (typeof variants)[number]) =>
      corner(
        v.box,
        v.box.x1,
        (units) =>
          `min(${this.em(units)}, ${round((100 * units) / lengthOf(v))}cqh)`,
      );

    // A size is drawn whole, at its natural size: its ink along the mark,
    // which can reach past the advance the font measures it by, and across
    // it as its own proportions have it.
    const drawVariant = (v: (typeof variants)[number]) => {
      const { box } = v;
      const piece: Piece = {
        box,
        x: box.x0,
        width: box.x1 - box.x0,
        y: box.y0,
        height: box.y1 - box.y0,
      };
      const along = this.em(lengthOf(v));
      // Never scaled up: a mark taller than the largest size, in a font with
      // no assembly, gets that size whole.
      const length = end ? `min(100%, ${along})` : along;
      return [
        `mask-image: ${image(piece)};`,
        `mask-size: ${lying ? `${length} auto` : `auto ${length}`};`,
      ];
    };

    // Each size draws the marks it's at least 90% of, or a radical's the
    // marks it's at least as tall as.
    const reaches = (v: (typeof variants)[number]) =>
      // The base size also draws a radical its min-height tall, its advance.
      !end
        ? v.advance / sizeFactor
        : v === variants[0]
          ? Math.max(lengthOf(v), v.advance)
          : lengthOf(v);
    // The mark's length is at most `length` long, native or turned. A mark
    // is at most --bamboo-font-mark-size across, as a turned one is, so where
    // that's shorter than the length, the longer side is the length; else
    // it's the side across from the size across.
    const along = lying ? "width" : "height";
    const across = lying ? "height" : "width";
    const atMost = (length: number) => {
      const l = this.em(length);
      if (!turned) return `(${along} <= ${l})`;
      if (size + this.upm / 100 <= length) {
        return `(width <= ${l}) and (height <= ${l})`;
      }
      const s = this.em(size + this.upm / 100);
      return `((${along} <= ${l}) and (${across} <= ${s})) or ((${across} <= ${l}) and (${along} <= ${s}))`;
    };
    const query = (condition: string, lines: string[], at?: Corner) => {
      const rules = [block(drawings, [...lines, ...(at?.sign ?? [])], "  ")];
      if (at) rules.push(block([`${native}::after`], at.bar, "  "));
      return `@container bamboo-mark ${condition} {\n${rules.join("\n\n")}\n}`;
    };

    if (parts.length) {
      // Above the largest size, the assembly, along the mark from its start:
      // top to bottom upright (the font's parts run bottom to top), left to
      // right lying. Its pieces fill the mark exactly.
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
        const start = lying ? part.box.x0 : part.box.y0;
        const piece: Piece = lying
          ? {
              box: part.box,
              x: start,
              width: part.fullAdvance,
              y: a0,
              height: assemblyAcross,
              stretched: part.extender,
            }
          : {
              box: part.box,
              x: a0,
              width: assemblyAcross,
              y: start,
              height: part.fullAdvance,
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
        const thickness = this.em(assemblyAcross);
        const at = end ? "100%" : "50%";
        sizes.push(lying ? `${length} ${thickness}` : `${thickness} ${length}`);
        positions.push(lying ? `${position} ${at}` : `${at} ${position}`);
      }
      css.push(
        query(
          `not (${atMost(reaches(variants[variants.length - 1]))})`,
          [
            "--bamboo-font-mark-reach: 0;",
            `mask-image:\n    ${images.join(",\n    ")};`,
            `mask-size: ${sizes.join(", ")};`,
            `mask-position: ${positions.join(", ")};`,
          ],
          cornered
            ? corner(ordered[0]!.box, a1, (units) => this.em(units))
            : undefined,
        ),
      );
    } else {
      // Without an assembly, the largest size draws every mark longer.
      const largest = variants[variants.length - 1];
      const at = cornered ? variantCorner(largest) : undefined;
      css.push(block(drawings, [...drawVariant(largest), ...(at?.sign ?? [])]));
      if (at) css.push(block([`${native}::after`], at.bar));
    }

    // Largest first, so a smaller size's later rule wins.
    const queried = parts.length ? variants : variants.slice(0, -1);
    for (const v of [...queried].reverse()) {
      css.push(
        query(
          atMost(reaches(v)),
          drawVariant(v),
          cornered ? variantCorner(v) : undefined,
        ),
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
    const selector = `${this.scope} :not(.bamboo-mark)[data-char="${cssString(char)}"]`;
    const piece: Piece = {
      box,
      x: box.x0,
      width,
      y: box.y0,
      height,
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

  /**
   * Where a radical's sign meets its bar. The bar runs back to `reach` from
   * the drawing's `right` edge, the middle of the sign's stroke, so the sign
   * draws the outside of the corner. The `arm` many fonts draw from the top
   * of the sign toward the bar runs from that far back.
   */
  private corner(
    box: Box,
    right: number,
  ): { reach: number; arm: number | null } {
    const rule = this.table.constants.radicalRuleThickness;
    const [outside, inside] = inkAt(box, box.y1 - rule * 1.5);
    const [, armEnd] = inkAt(box, box.y1 - rule / 2);
    return {
      reach: right - (outside + inside) / 2,
      arm: armEnd - inside > rule ? right - inside : null,
    };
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
        inkX0: ink ? bbox.minX : 0,
        y0: ink ? bbox.minY : 0,
        y1: ink ? bbox.maxY : 0,
      };
      this.boxes.set(glyph, box);
    }
    return box;
  }

  /**
   * A piece as an SVG data URI, the size of its layer, with the font's y up
   * flipped to the screen's y down. Every layer but an extender's keeps the
   * piece's proportions, so only an extender needs `preserveAspectRatio` to
   * stretch.
   */
  private uri(piece: Piece): string {
    const { box, x, width, y, height } = piece;
    const stretch = piece.stretched ? ' preserveAspectRatio="none"' : "";
    // Rounded, since a number's last digits differ between machines.
    const viewBox = [x, -(y + height), width, height].map(round).join(" ");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${stretch}><path d="${pathData(box.commands, (px, py) => [px, -py])}"/></svg>`;
    return dataUri(svg);
  }

  private em(units: number): string {
    return `${round(units / this.upm)}em`;
  }
}

/**
 * Turns a mark's drawing, centred on it, a quarter turn the other way:
 * clockwise from upright to lying, and back from lying to upright.
 */
function turn(fromLying: boolean): string {
  return `translate(-50%, -50%) rotate(${fromLying ? "-90deg" : "90deg"})`;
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

/** The left and right of an outline's rightmost ink at a height. */
function inkAt(box: Box, y: number): [number, number] {
  const crossings: number[] = [];
  let from: [number, number] = [0, 0];
  let start = from;
  const lineTo = (to: [number, number]) => {
    const [[x0, y0], [x1, y1]] = [from, to];
    if (y0 <= y !== y1 <= y) {
      crossings.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    }
    from = to;
  };
  for (const { command, args } of box.commands) {
    if (command === "closePath") {
      lineTo(start);
      continue;
    }
    const points: [number, number][] = [];
    for (let i = 0; i + 1 < args.length; i += 2) {
      points.push([args[i]!, args[i + 1]!]);
    }
    if (command === "moveTo") {
      from = start = points[0]!;
      continue;
    }
    // A curve as short lines, each point by de Casteljau's algorithm.
    const controls = [from, ...points];
    const steps = points.length === 1 ? 1 : 16;
    for (let i = 1; i <= steps; i++) {
      let level = controls;
      while (level.length > 1) {
        level = level
          .slice(1)
          .map(([x, py], j) => [
            level[j]![0] + (i / steps) * (x - level[j]![0]),
            level[j]![1] + (i / steps) * (py - level[j]![1]),
          ]);
      }
      lineTo(level[0]!);
    }
  }
  crossings.sort((a, b) => a - b);
  return [crossings.at(-2) ?? box.x1, crossings.at(-1) ?? box.x1];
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

/**
 * An SVG as a data URI, which is smaller than base64: only the characters a
 * URL or the CSS string can't hold are escaped, and a data URI's `<` and `>`
 * need not be.
 */
function dataUri(svg: string): string {
  const escaped = svg
    .replace(/"/g, "'")
    .replace(/%/g, "%25")
    .replace(/#/g, "%23");
  return `url("data:image/svg+xml,${escaped}")`;
}

/** A selector for the elements named by any of `chars`. */
function is(chars: string[]): string {
  const named = chars.map((c) => `[data-char="${cssString(c)}"]`);
  return named.length === 1 ? named[0]! : `:is(${named.join(",")})`;
}

/**
 * What a piece draws, to tell marks drawn alike apart: its region and its
 * outline's points and commands, in any order, so that two glyphs drawn
 * alike from different starting points match. Mirrored, the points are
 * flipped across the mark, within the region.
 */
function pieceKey(piece: Piece, mirrored: boolean, mark: Mark): string {
  const { box, x, width, y, height } = piece;
  // Across an upright mark is the glyph's x; across a lying one, its y.
  const acrossX = !mark.lying;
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
  return `[${width} ${height} ${commands.sort().join(" ")} ${points.sort().join(" ")}]`;
}

/** A character inside a CSS string in double quotes. */
function cssString(char: string): string {
  return char.replace(/["\\]/g, "\\$&");
}
