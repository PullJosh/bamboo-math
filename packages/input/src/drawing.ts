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
 * A part of a bead's drawing passed to `stack`, `beside` or `cells`: a slot
 * marker, an element built with `h`, a mark, or another helper's element.
 */
export type Part = ElementDescription | SlotMarker;

/** Where narrower parts sit across a stack, or within a column of cells. */
export type Align = "start" | "center" | "end";

/**
 * A mark's side: a start mark opens toward what follows it, as `(` does,
 * and an end mark toward what precedes it, as `)` does.
 */
export type Side = "start" | "end";

/**
 * Where a stack's baseline is: centred on the math axis, or at a part's own
 * baseline, its top edge or its bottom edge. `index` counts the parts as
 * passed, absent optional slots included.
 */
export type StackBaseline =
  "centered" | { index: number; at: "baseline" | "above" | "below" };

/** What `stack` takes beside its parts. Other keys are attributes. */
export interface StackOptions {
  baseline: StackBaseline;
  /**
   * How far to raise the stack's baseline above the text's, as any CSS
   * length; negative lowers it.
   */
  raise?: string;
  /** Where narrower parts sit across the stack. `"center"` unless set. */
  align?: Align;
  [attribute: string]: unknown;
}

/** What `beside` takes beside its parts. Other keys are attributes. */
export interface BesideOptions {
  /**
   * `"centered"` centres the parts on the math axis. Unless set, they sit
   * on the baseline they share.
   */
  baseline?: "centered";
  [attribute: string]: unknown;
}

/** What `cells` takes beside its parts. Other keys are attributes. */
export interface CellsOptions {
  /** How many cells are in each row. */
  columns: number;
  /**
   * Where narrower parts sit in their column: one for every column, or one
   * per column. `"center"` unless set.
   */
  align?: Align | readonly Align[];
  /**
   * `"centered"` (unless set) centres the cells on the math axis.
   * `"first-row-baseline"` puts them on their first row's baseline.
   */
  baseline?: "centered" | "first-row-baseline";
  [attribute: string]: unknown;
}

/**
 * The characters a mark can be named by that editors offer (ADR 0034): the
 * ones the input has a built-in shape for, and the stretchy ones the shipped
 * math fonts draw. `mark` takes any other character too.
 *
 * | Character | Name                            | Built-in shape                |
 * | --------- | ------------------------------- | ----------------------------- |
 * | `(` `)`   | parentheses                     | `parenShape`                  |
 * | `[` `]`   | square brackets                 | `bracketShape`                |
 * | `{` `}`   | curly braces                    | `braceShape`                  |
 * | `⟨` `⟩`   | angle brackets                  | `angleShape`                  |
 * | `\|`      | vertical bar                    | `verticalBarShape`            |
 * | `‖`       | double vertical bar             | `doubleVerticalBarShape`      |
 * | `√`       | radical sign                    | `radicalShape`                |
 * | `⌈` `⌉`   | ceiling brackets                | none                          |
 * | `⌊` `⌋`   | floor brackets                  | none                          |
 * | `⟦` `⟧`   | white square brackets           | none                          |
 * | `⏞` `⏟`   | over and under braces           | none                          |
 * | `⎴` `⎵`   | over and under square brackets  | none                          |
 * | `⏜` `⏝`   | over and under parentheses      | none                          |
 * | `/` `\`   | slash and backslash             | none                          |
 * | `↑` `↓` `↕` | up, down and up-down arrows   | none                          |
 *
 * A closing character's built-in shape is its opening one's, mirrored.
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

/** One of `markCharacters`: a character editors offer to name a mark by. */
export type MarkCharacter = (typeof markCharacters)[number];

/**
 * A mark's shape: the opening version, drawn upright and facing right, as
 * an SVG path in its viewBox. A mark stretches the path to fill its box, and
 * draws it mirrored for `side: "end"` and turned a quarter turn when it lies
 * across a stack.
 */
export interface MarkShape {
  /**
   * Names the mark's class, `math-mark-<name>`, and the variable that sets
   * its size, `--math-mark-<name>-size`.
   */
  name: string;
  /**
   * The character the shape draws, which a mark drawn with it is named by,
   * so that a math font draws it. Unset for marks that aren't a character,
   * such as a fraction's bar.
   */
  char?: string;
  viewBox: string;
  path: string;
  /**
   * How thick the mark is across its long direction, as a CSS length:
   * its width upright, its height lying across a stack.
   */
  size: string;
  /** Snaps straight lines to whole pixels, as a border is. */
  crisp?: boolean;
}

/** What `mark` takes beside its shape. Other keys are attributes. */
export interface MarkOptions {
  /**
   * `"start"` (unless set) opens toward what follows the mark, `"end"`
   * toward what precedes it.
   */
  side?: Side;
  [attribute: string]: unknown;
}

/** What `mark` takes beside its character. Other keys are attributes. */
export interface CharacterMarkOptions {
  /**
   * The shape to draw a character the input has no built-in shape for,
   * when no math font draws it either. Without one, it's drawn as text.
   */
  shape?: MarkShape;
  [attribute: string]: unknown;
}

/**
 * A mark's element description, which keeps its character, the shape it's
 * drawn with (none when it's drawn as text) and its side.
 */
export interface MarkDescription extends ElementDescription<never> {
  readonly mark: {
    char: string | undefined;
    shape: MarkShape | undefined;
    side: Side;
    attributes: Attributes;
  };
}

/** A part `cells` takes: anything but a mark. */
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
 * A straight bar, as thick as a mark's line, such as a fraction's bar
 * across a stack. It isn't a character, so no math font draws it.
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

/**
 * Draws a mark named by its character, stretched to fill the space it's
 * given: up and down beside other parts, or across a stack. It's drawn by
 * the input's math font when its font stylesheet has the character; else by
 * the input's built-in shape for it; else by `shape`; else as the character's
 * text, unstretched (ADR 0034).
 */
export function mark(
  char: MarkCharacter | (string & {}),
  options?: CharacterMarkOptions,
): MarkDescription;
/**
 * Draws a mark that isn't named by a character, such as a fraction's bar:
 * a shape that stretches to fill the space it's given. A shape with a
 * `char` is named by it, so a math font draws it.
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

/**
 * Stacks parts one above another, with the stack's baseline where
 * `baseline` says. Marks lie across the stack.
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
 * Puts parts side by side on the baseline they share, or centred on the
 * math axis. Marks stand upright and stretch to the tallest part.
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
 * Lays parts out in rows of `columns` cells, filled left to right. The
 * cells in each row share a baseline. Each part has its own cell, so an
 * absent optional slot leaves its cell empty.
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
