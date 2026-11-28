import {
  h,
  type AddressIn,
  type Attributes,
  type ElementDescription,
  type SlotMarker,
} from "./renderer.js";

// Helpers that lay a bead's parts out on the baseline (ADR 0025). Like `h`
// and `renderSlot`, they return plain element descriptions, with classes that
// base.css styles: the author says where a bead's baseline is, and the
// helper picks the display, the layout containment and any extra elements
// that put it there.

/**
 * AI-GENERATED DESCRIPTION: One part of a bead's drawing, as passed to
 * {@link stack} or {@link beside}: a slot marker, an element from {@link h},
 * a {@link mark}, or another layout helper's result.
 */
export type Part = ElementDescription | SlotMarker;

/**
 * AI-GENERATED DESCRIPTION: Where a narrower part sits across the width of a
 * stack or a column of cells.
 */
export type Align = "start" | "center" | "end";

/**
 * A mark's side: a start mark opens toward what follows it, as `(` does,
 * and an end mark toward what precedes it, as `)` does.
 */
export type Side = "start" | "end";

/**
 * AI-GENERATED DESCRIPTION: Where a {@link stack} puts its baseline.
 *
 * `"centered"` centers the stack on the math axis. Otherwise the baseline is
 * taken from one part, by its `index` among the parts as passed (counting
 * absent optional slots): its own baseline (`"baseline"`), its top edge
 * (`"above"`) or its bottom edge (`"below"`).
 */
export type StackBaseline =
  "centered" | { index: number; at: "baseline" | "above" | "below" };

/**
 * AI-GENERATED DESCRIPTION: Options for {@link stack}. Keys other than those
 * listed become attributes of the stack's element.
 */
export interface StackOptions {
  /** AI-GENERATED DESCRIPTION: Where the stack's baseline is. */
  baseline: StackBaseline;
  /**
   * AI-GENERATED DESCRIPTION: How far to raise the stack above the baseline
   * of the text around it, as a CSS length. A negative length lowers it.
   */
  raise?: string;
  /**
   * AI-GENERATED DESCRIPTION: Where narrower parts sit across the stack.
   * Defaults to `"center"`.
   */
  align?: Align;
  [attribute: string]: unknown;
}

/**
 * AI-GENERATED DESCRIPTION: Options for {@link beside}. Keys other than those
 * listed become attributes of the element.
 */
export interface BesideOptions {
  /**
   * AI-GENERATED DESCRIPTION: Set to `"centered"` to center the row of parts
   * on the math axis. By default the parts sit on the baseline they share.
   */
  baseline?: "centered";
  [attribute: string]: unknown;
}

/**
 * AI-GENERATED DESCRIPTION: Options for {@link cells}. Keys other than those
 * listed become attributes of the element.
 */
export interface CellsOptions {
  /** AI-GENERATED DESCRIPTION: The number of cells in each row. */
  columns: number;
  /**
   * AI-GENERATED DESCRIPTION: Where narrower parts sit in their column: one
   * value for all columns, or an array with one per column. Defaults to
   * `"center"`.
   */
  align?: Align | readonly Align[];
  /**
   * AI-GENERATED DESCRIPTION: Where the grid's baseline is. `"centered"`, the
   * default, centers the grid on the math axis. `"first-row-baseline"` uses
   * the baseline of the first row.
   */
  baseline?: "centered" | "first-row-baseline";
  [attribute: string]: unknown;
}

// ADR 0034.
/**
 * AI-GENERATED DESCRIPTION: The characters editors offer for naming a
 * {@link mark}. {@link mark} accepts other characters too.
 *
 * The list holds every character the input has a built-in shape for, and the
 * stretchy characters the math fonts shipped with the input can draw. A
 * character with no built-in shape is drawn as plain text, without
 * stretching, unless a font stylesheet draws it or the mark is given a
 * `shape`.
 *
 * | Character     | Name                           | Built-in shape |
 * | ------------- | ------------------------------ | -------------- |
 * | `(` `)`       | parentheses                    | yes            |
 * | `[` `]`       | square brackets                | yes            |
 * | `{` `}`       | curly braces                   | yes            |
 * | `⟨` `⟩`       | angle brackets                 | yes            |
 * | `\|`          | vertical bar                   | yes            |
 * | `‖`           | double vertical bar            | yes            |
 * | `√`           | radical sign                   | yes            |
 * | `⌈` `⌉`       | ceiling brackets               | no             |
 * | `⌊` `⌋`       | floor brackets                 | no             |
 * | `⟦` `⟧`       | white square brackets          | no             |
 * | `⏞` `⏟`       | over and under braces          | no             |
 * | `⎴` `⎵`       | over and under square brackets | no             |
 * | `⏜` `⏝`       | over and under parentheses     | no             |
 * | `/` `\`       | slash and backslash            | no             |
 * | `↑` `↓` `↕`   | up, down and up-down arrows    | no             |
 */
export const markCharacters = [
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
  "⏞",
  "⏟",
  "⎴",
  "⎵",
  "⏜",
  "⏝",
  "/",
  "\\",
  "↑",
  "↓",
  "↕",
] as const;

/** AI-GENERATED DESCRIPTION: One of the {@link markCharacters}. */
export type MarkCharacter = (typeof markCharacters)[number];

/**
 * AI-GENERATED DESCRIPTION: The drawing of a {@link mark}, as an SVG path.
 *
 * Draw the opening version, upright and facing right, such as `(`. The path
 * is stretched to fill the mark's box, mirrored for a mark on the `"end"`
 * side, and turned a quarter turn when the mark lies across a {@link stack}.
 */
export interface MarkShape {
  /**
   * AI-GENERATED DESCRIPTION: A name for the shape. The mark gets the class
   * `math-mark-<name>`, and the CSS custom property
   * `--math-mark-<name>-size` overrides `size`.
   */
  name: string;
  /**
   * AI-GENERATED DESCRIPTION: The character the shape stands for, so a font
   * stylesheet can draw the math font's version instead. Leave it out for a
   * mark that isn't a character, such as a fraction bar.
   */
  char?: string;
  /** AI-GENERATED DESCRIPTION: The SVG `viewBox` the path is drawn in. */
  viewBox: string;
  /** AI-GENERATED DESCRIPTION: The SVG path data. */
  path: string;
  /**
   * AI-GENERATED DESCRIPTION: The mark's thickness as a CSS length: its width
   * when upright and its height when lying across a stack. Its length always
   * stretches to fit.
   */
  size: string;
  /**
   * AI-GENERATED DESCRIPTION: Whether to snap straight lines to whole pixels,
   * as a CSS border is. Use it for shapes made of horizontal and vertical
   * lines.
   */
  crisp?: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: Options for a {@link mark} drawn from a
 * {@link MarkShape}. Keys other than those listed become attributes of the
 * mark's element.
 */
export interface MarkOptions {
  /**
   * AI-GENERATED DESCRIPTION: Which way the mark opens. `"start"`, the
   * default, opens toward what follows it, as `(` does. `"end"` mirrors it to
   * open toward what precedes it, as `)` does.
   */
  side?: Side;
  [attribute: string]: unknown;
}

/**
 * AI-GENERATED DESCRIPTION: Options for a {@link mark} named by a character.
 * Keys other than those listed become attributes of the mark's element.
 */
export interface CharacterMarkOptions {
  /**
   * AI-GENERATED DESCRIPTION: The shape to draw when the input has no
   * built-in shape for the character and the math font doesn't draw it.
   * Without one, the character is drawn as text at its normal size.
   */
  shape?: MarkShape;
  [attribute: string]: unknown;
}

/**
 * AI-GENERATED DESCRIPTION: The element a {@link mark} returns. It remembers
 * how it was made, so {@link stack} can redraw it lying across.
 */
export interface MarkDescription extends ElementDescription<never> {
  /**
   * AI-GENERATED DESCRIPTION: The mark's character, its shape (`undefined`
   * when drawn as text), its side and its extra attributes.
   */
  readonly mark: {
    char: string | undefined;
    shape: MarkShape | undefined;
    side: Side;
    attributes: Attributes;
  };
}

/**
 * AI-GENERATED DESCRIPTION: One part passed to {@link cells}: any
 * {@link Part} except a mark.
 */
export type CellPart =
  SlotMarker | (ElementDescription & { readonly mark?: undefined });

/** A parenthesis. */
export const parenShape: MarkShape = {
  name: "paren",
  char: "(",
  viewBox: "0 0 10 100",
  path: "M9 1 Q1 50 9 99",
  size: "0.3em",
};

/** A square bracket. */
export const bracketShape: MarkShape = {
  name: "bracket",
  char: "[",
  viewBox: "0 0 10 100",
  path: "M9 0 L2 0 L2 100 L9 100",
  size: "0.25em",
  crisp: true,
};

/** A curly brace. */
export const braceShape: MarkShape = {
  name: "brace",
  char: "{",
  viewBox: "0 0 10 100",
  path: "M9 1 C5 1 5 3 5 8 L5 42 C5 47 4 50 1 50 C4 50 5 53 5 58 L5 92 C5 97 5 99 9 99",
  size: "0.45em",
};

/** An angle bracket. */
export const angleShape: MarkShape = {
  name: "angle",
  char: "⟨",
  viewBox: "0 0 10 100",
  path: "M9 1 L2 50 L9 99",
  size: "0.3em",
};

/** A vertical bar, such as an absolute value's. */
export const verticalBarShape: MarkShape = {
  name: "vertical-bar",
  char: "|",
  viewBox: "0 0 10 100",
  path: "M5 0 L5 100",
  size: "0.2em",
  crisp: true,
};

/** A double vertical bar, such as a norm's. */
export const doubleVerticalBarShape: MarkShape = {
  name: "double-vertical-bar",
  char: "‖",
  viewBox: "0 0 10 100",
  path: "M3 0 L3 100 M7 0 L7 100",
  size: "0.3em",
  crisp: true,
};

/**
 * AI-GENERATED DESCRIPTION: A straight line as thick as the input's other
 * mark lines, for a fraction bar or an overline. Pass it to {@link mark} and
 * put the mark in a {@link stack} to draw it lying across.
 *
 * @example
 * ```ts
 * import { barShape, mark, renderSlot, stack } from "@math-libraries/input";
 *
 * stack([mark(barShape), renderSlot("body")], {
 *   baseline: { index: 1, at: "baseline" },
 * });
 * ```
 */
export const barShape: MarkShape = {
  name: "bar",
  viewBox: "0 0 10 10",
  path: "M5 0 L5 10",
  size: "var(--math-input-mark-thickness)",
  crisp: true,
};

/** A radical sign, whose top meets a bar along the top of what follows. */
export const radicalShape: MarkShape = {
  name: "radical",
  char: "√",
  viewBox: "0 0 10 20",
  path: "M0.5 12.4 L2.3 11.2 L4.8 19.5 L10 0",
  size: "0.65em",
};

/** The characters with a built-in shape, and the side it's drawn on. */
const builtInMarks: ReadonlyMap<string, { shape: MarkShape; side: Side }> =
  new Map([
    ["(", { shape: parenShape, side: "start" }],
    [")", { shape: parenShape, side: "end" }],
    ["[", { shape: bracketShape, side: "start" }],
    ["]", { shape: bracketShape, side: "end" }],
    ["{", { shape: braceShape, side: "start" }],
    ["}", { shape: braceShape, side: "end" }],
    ["⟨", { shape: angleShape, side: "start" }],
    ["⟩", { shape: angleShape, side: "end" }],
    ["|", { shape: verticalBarShape, side: "start" }],
    ["‖", { shape: doubleVerticalBarShape, side: "start" }],
    ["√", { shape: radicalShape, side: "start" }],
  ]);

// ADR 0034.
/**
 * AI-GENERATED DESCRIPTION: Draws a mark named by a character, such as a
 * bracket, stretched to fill the space it's given.
 *
 * Beside other parts it stretches up and down; in a {@link stack} it lies
 * across. It's drawn by the first of these that can: the math font, if a
 * font stylesheet for the input draws the character; the input's built-in
 * shape for the character; `options.shape`; or the character as text, not
 * stretched. The characters with a built-in shape are `(` `)` `[` `]` `{`
 * `}` `⟨` `⟩` `|` `‖` and `√`.
 *
 * @example
 * ```ts
 * import { beside, mark, renderSlot } from "@math-libraries/input";
 *
 * beside([mark("|"), renderSlot("body"), mark("|")]);
 * ```
 */
export function mark(
  char: MarkCharacter | (string & {}),
  options?: CharacterMarkOptions,
): MarkDescription;
/**
 * AI-GENERATED DESCRIPTION: Draws a mark from a {@link MarkShape}, such as
 * a fraction bar, stretched to fill the space it's given. If the shape has a
 * `char`, a font stylesheet for the input can draw the math font's version
 * instead.
 *
 * @example
 * ```ts
 * import { mark, type MarkShape } from "@math-libraries/input";
 *
 * const bar: MarkShape = {
 *   name: "bar",
 *   viewBox: "0 0 10 10",
 *   path: "M5 0 L5 10",
 *   size: "var(--math-input-mark-thickness)",
 *   crisp: true,
 * };
 * mark(bar);
 * ```
 */
export function mark(shape: MarkShape, options?: MarkOptions): MarkDescription;
export function mark(
  named: string | MarkShape,
  options: CharacterMarkOptions | MarkOptions = {},
): MarkDescription {
  if (typeof named === "string") {
    const { shape: fallback, ...attributes } = options;
    const builtIn = builtInMarks.get(named);
    return drawMark(
      named,
      builtIn?.shape ?? (fallback as MarkShape | undefined),
      builtIn?.side ?? "start",
      attributes as Attributes,
      false,
    );
  }
  const { side = "start", ...attributes } = options as MarkOptions;
  return drawMark(
    charOf(named, side),
    named,
    side,
    attributes as Attributes,
    false,
  );
}

/**
 * The character a shape draws on a side: the closing character on the end
 * side of a built-in shape that has one, else the shape's own.
 */
function charOf(shape: MarkShape, side: Side): string | undefined {
  for (const [char, builtIn] of builtInMarks) {
    if (builtIn.shape === shape && builtIn.side === side) return char;
  }
  return shape.char;
}

// The layout helpers pick the CSS that puts the baseline where asked
// (ADR 0025).
/**
 * AI-GENERATED DESCRIPTION: Stacks parts one above another, top first, as in
 * a fraction or a big operator with limits. Marks in the stack lie across
 * it.
 *
 * @throws If `options.baseline` names a part index that doesn't exist.
 *
 * @example
 * ```ts
 * import { mark, renderSlot, stack } from "@math-libraries/input";
 *
 * stack(
 *   [
 *     renderSlot("upper"),
 *     mark("⏟"),
 *     renderSlot("lower", { size: "script" }),
 *   ],
 *   { baseline: { index: 0, at: "baseline" } },
 * );
 * ```
 */
export function stack<const P extends readonly Part[]>(
  parts: P,
  options: StackOptions,
): ElementDescription<AddressIn<P>> {
  const { baseline, raise, align = "center", ...rest } = options;
  const attributes = rest as Attributes;
  const children = parts.map((part) =>
    hold(isMark(part) ? across(part) : part),
  );
  if (baseline !== "centered") {
    const { index } = baseline;
    if (!Number.isInteger(index) || index < 0 || index >= parts.length) {
      throw new Error(
        `A stack of ${parts.length} parts has no part ${index} to take its baseline from.`,
      );
    }
    children[index] = withAttributes(children[index]!, {
      "data-baseline-part": true,
    });
  }
  let display: string;
  let inner: Part[];
  if (baseline === "centered" || baseline.at === "baseline") {
    // Rule 1: an inline-block's baseline is its last line of text. Every
    // part but the baseline part has none, so that's the baseline part's,
    // whether the stack is read by its first line or its last.
    display = "math-stack-blocks";
    inner =
      baseline === "centered"
        ? children
        : children.map((part, i) =>
            i === baseline.index ? part : contained(part),
          );
  } else {
    // Rule 2: a grid's baseline is its first item's, and a contained item
    // has none, so it's the item's bottom edge. The first item is part 0
    // itself, or an element around the parts down to the edge.
    display = "math-stack-grid";
    const { index, at } = baseline;
    const end = at === "below" ? index + 1 : index;
    inner =
      at === "below" && index === 0
        ? [contained(children[0]!), ...children.slice(1)]
        : [
            h("span", { class: "math-stack-edge" }, ...children.slice(0, end)),
            ...children.slice(end),
          ];
  }
  return shifted(
    h(
      "span",
      withClass(attributes, `math-stack ${display} math-align-${align}`),
      ...inner,
    ),
    baseline === "centered",
    raise,
  ) as ElementDescription<AddressIn<P>>;
}

/**
 * AI-GENERATED DESCRIPTION: Puts parts side by side, left to right, on the
 * baseline they share. Marks among them stand upright and stretch to the
 * height of the tallest part.
 */
export function beside<const P extends readonly Part[]>(
  parts: P,
  options: BesideOptions = {},
): ElementDescription<AddressIn<P>> {
  const { baseline, ...rest } = options;
  return shifted(
    h("span", withClass(rest as Attributes, "math-beside"), ...parts.map(hold)),
    baseline === "centered",
    undefined,
  ) as ElementDescription<AddressIn<P>>;
}

/**
 * AI-GENERATED DESCRIPTION: Lays parts out in a grid with `options.columns`
 * cells in each row, filling each row left to right before starting the
 * next. The cells in a row share a baseline.
 *
 * Each part gets its own cell, so an absent optional slot leaves an empty
 * cell rather than shifting the others.
 *
 * @throws If a part is a mark. Put marks around the grid with
 *   {@link beside} instead.
 */
export function cells<const P extends readonly CellPart[]>(
  parts: P,
  options: CellsOptions,
): ElementDescription<AddressIn<P>> {
  const { columns, align = "center", baseline = "centered", ...rest } = options;
  const placed = parts.map((part, i) => {
    if (isMark(part)) {
      throw new Error("Cells can't hold a mark: put marks around them.");
    }
    const column = i % columns;
    const justify = typeof align === "string" ? align : align[column];
    return withAttributes(hold(part), {
      style: `grid-area: ${Math.floor(i / columns) + 1} / ${column + 1}; justify-self: ${justify ?? "center"}`,
    });
  });
  const grid = withAttributes(
    h("span", withClass(rest as Attributes, "math-cells"), ...placed),
    { style: `grid-template-columns: repeat(${columns}, auto)` },
  );
  return shifted(
    grid,
    baseline === "centered",
    undefined,
  ) as ElementDescription<AddressIn<P>>;
}

/** Helpers' elements that are moved off their baseline by vertical-align. */
type Shifted = ElementDescription & { readonly lineHolder?: true };

/**
 * Centres an element on the axis or raises it, and records that it only
 * moves when it's in a line of text, so a helper it's a part of puts it in
 * a line holder.
 */
function shifted(
  element: ElementDescription,
  centered: boolean,
  raise: string | undefined,
): ElementDescription {
  if (!centered && raise === undefined) return element;
  // `middle` centres the margin box, so margins raise it exactly, and make
  // room for it: twice the raise below to raise it, or above to lower it.
  const style = centered
    ? "vertical-align: middle" +
      (raise === undefined
        ? ""
        : `; margin-top: max(0px, -2 * (${raise})); margin-bottom: max(0px, 2 * (${raise}))`)
    : `vertical-align: ${raise}`;
  const result: Shifted = {
    ...withAttributes(element, { style }),
    lineHolder: true,
  } as ElementDescription;
  return result;
}

/**
 * A part as a helper's item. vertical-align does nothing on a grid item or a
 * block, so a centred or raised helper is put back in a line of text.
 */
function hold(part: Part): Part {
  if (part.kind === "element" && (part as Shifted).lineHolder) {
    return h("span", { class: "math-line-holder" }, part);
  }
  return part;
}

function isMark(part: Part): part is MarkDescription {
  return part.kind === "element" && "mark" in part && part.mark !== undefined;
}

/** A mark redrawn to lie across a stack. */
function across(part: MarkDescription): MarkDescription {
  const { char, shape, side, attributes } = part.mark;
  return drawMark(char, shape, side, attributes, true);
}

/**
 * A mark's element: a span, named by its character, holding the built-in
 * drawing, `math-mark-drawing`, which a font stylesheet that draws the
 * character hides, drawing the span's `::before` instead (ADR 0033). The
 * drawing is the shape's SVG, or without a shape, the character as text.
 */
function drawMark(
  char: string | undefined,
  shape: MarkShape | undefined,
  side: Side,
  attributes: Attributes,
  lying: boolean,
): MarkDescription {
  const classes =
    `math-mark math-mark-${shape ? shape.name : "text"} math-mark-${side}` +
    (lying ? " math-mark-across" : "") +
    (shape?.crisp ? " math-mark-crisp" : "");
  const own = withClass(attributes, classes);
  if (char !== undefined) own["data-char"] = char;
  if (shape) {
    const size = `--math-mark-size: var(--math-mark-${shape.name}-size, ${shape.size})`;
    own.style = own.style ? `${size}; ${own.style}` : size;
  }
  own["aria-hidden"] = "true";
  const drawing = shape
    ? drawShape(shape, side, lying)
    : h("span", { class: "math-mark-drawing" }, char ?? "");
  return {
    ...h("span", own, drawing),
    mark: { char, shape, side, attributes },
  };
}

/** A shape's SVG, mirrored on the end side and turned when lying. */
function drawShape(
  shape: MarkShape,
  side: Side,
  lying: boolean,
): ElementDescription<never> {
  const [x, y, width, height] = shape.viewBox
    .trim()
    .split(/[\s,]+/)
    .map(Number) as [number, number, number, number];
  // The end version is the start version mirrored left to right. Lying
  // across a stack, it's turned a quarter turn clockwise, so a start mark
  // opens down onto what follows it.
  const mirror =
    side === "end" ? `translate(${2 * x + width} 0) scale(-1 1)` : undefined;
  const turn = lying
    ? `translate(${height} 0) rotate(90) translate(${-x} ${-y})`
    : undefined;
  const path = h("path", {
    d: shape.path,
    "vector-effect": "non-scaling-stroke",
    "shape-rendering": shape.crisp ? "crispEdges" : undefined,
  });
  const drawn = h(
    "g",
    { transform: turn },
    h("g", { transform: mirror }, path),
  );
  return h(
    "svg",
    {
      class: "math-mark-drawing",
      viewBox: lying ? `0 0 ${height} ${width}` : shape.viewBox,
      preserveAspectRatio: "none",
    },
    drawn,
  );
}

function contained(part: Part): Part {
  return withAttributes(part, { class: "math-stack-contained" });
}

function withClass(attributes: Attributes, name: string): Attributes {
  const existing = attributes.class;
  return {
    ...attributes,
    class: existing ? `${name} ${existing}` : name,
  };
}

/**
 * A part or element with more attributes: classes and styles are added to
 * its own, anything else replaces it.
 */
function withAttributes<T extends Part>(part: T, added: Attributes): T {
  const attributes = { ...part.attributes };
  for (const [name, value] of Object.entries(added)) {
    const existing = attributes[name];
    if (name === "class" && existing) {
      attributes.class = `${existing} ${value}`;
    } else if (name === "style" && existing) {
      attributes.style = `${existing}; ${value}`;
    } else {
      attributes[name] = value;
    }
  }
  return { ...part, attributes };
}
