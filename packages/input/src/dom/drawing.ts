import {
  h,
  type AddressIn,
  type Attributes,
  type ElementDescription,
  type SlotMarker,
} from "./renderer.js";

// Helpers that lay a bead's parts out on the baseline (ADR 0025). Like `h`
// and `slot`, they return plain element descriptions, with classes that
// base.css styles: the author says where a bead's baseline is, and the
// helper picks the display, the layout containment and any extra elements
// that put it there.

/**
 * A part of a bead's drawing passed to `stack`, `beside` or `cells`: a slot
 * marker, an element built with `h`, a mark, or another helper's element.
 */
export type Part = ElementDescription<any> | SlotMarker<any>;

/** Where narrower parts sit across a stack, or within a column of cells. */
export type Align = "start" | "center" | "end";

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
  side?: "start" | "end";
  [attribute: string]: unknown;
}

/** A mark's element description, which keeps its shape and side. */
export interface MarkDescription extends ElementDescription<never> {
  readonly mark: {
    shape: MarkShape;
    side: "start" | "end";
    attributes: Attributes;
  };
}

/** A part `cells` takes: anything but a mark. */
export type CellPart =
  SlotMarker<any> | (ElementDescription<any> & { readonly mark?: undefined });

/** A parenthesis. */
export const parenShape: MarkShape = {
  name: "paren",
  viewBox: "0 0 10 100",
  path: "M9 1 Q1 50 9 99",
  size: "0.3em",
};

/** A square bracket. */
export const bracketShape: MarkShape = {
  name: "bracket",
  viewBox: "0 0 10 100",
  path: "M9 0 L2 0 L2 100 L9 100",
  size: "0.25em",
  crisp: true,
};

/** A curly brace. */
export const braceShape: MarkShape = {
  name: "brace",
  viewBox: "0 0 10 100",
  path: "M9 1 C5 1 5 3 5 8 L5 42 C5 47 4 50 1 50 C4 50 5 53 5 58 L5 92 C5 97 5 99 9 99",
  size: "0.45em",
};

/** An angle bracket. */
export const angleShape: MarkShape = {
  name: "angle",
  viewBox: "0 0 10 100",
  path: "M9 1 L2 50 L9 99",
  size: "0.3em",
};

/**
 * A straight bar, as thick as a mark's line: a fraction's bar across a
 * stack, or an absolute value's bar beside its contents.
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
  viewBox: "0 0 10 20",
  path: "M0.5 12.4 L2.3 11.2 L4.8 19.5 L10 0",
  size: "0.65em",
};

/**
 * Draws a mark: a shape that stretches to fill the space it's given, up and
 * down beside other parts, or across a stack.
 */
export function mark(
  shape: MarkShape,
  options: MarkOptions = {},
): MarkDescription {
  const { side = "start", ...attributes } = options;
  return drawMark(shape, side, attributes as Attributes, false);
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
  const { shape, side, attributes } = part.mark;
  return drawMark(shape, side, attributes, true);
}

function drawMark(
  shape: MarkShape,
  side: "start" | "end",
  attributes: Attributes,
  lying: boolean,
): MarkDescription {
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
  const classes =
    `math-mark math-mark-${shape.name} math-mark-${side}` +
    (lying ? " math-mark-across" : "") +
    (shape.crisp ? " math-mark-crisp" : "");
  const own = withClass(attributes, classes);
  const size = `--math-mark-size: var(--math-mark-${shape.name}-size, ${shape.size})`;
  const element = h(
    "svg",
    {
      ...own,
      style: own.style ? `${size}; ${own.style}` : size,
      viewBox: lying ? `0 0 ${height} ${width}` : shape.viewBox,
      preserveAspectRatio: "none",
      "aria-hidden": "true",
    },
    drawn,
  );
  return { ...element, mark: { shape, side, attributes } };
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
