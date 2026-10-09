import type {
  Bead,
  BeadType,
  LayoutNode,
  PathStep,
  Position,
  Range,
  Selection,
  SlotArrayItem,
  Strand,
} from "@math-libraries/input";

// A debug renderer: draws contents roughly like typeset math, with every
// bead and slot in a box that the page's debug toggles can show or label.

type SlotAddress =
  | { slot: string }
  | { array: string; item: number; slot: string }
  | { array: string; row: number; col: number; slot: string };

interface Context {
  selection: Selection;
  range: Range;
  beadTypes: readonly BeadType[];
}

/**
 * Draws contents with the selection in place: its range shaded, the caret at
 * its head and a marker at its anchor.
 */
export function renderInput(
  root: Strand,
  selection: Selection,
  range: Range,
  beadTypes: readonly BeadType[],
): HTMLElement {
  const el = h("span", "math");
  el.append(renderStrand(root, [], { selection, range, beadTypes }));
  return el;
}

function renderStrand(
  strand: Strand,
  path: PathStep[],
  ctx: Context,
): HTMLElement {
  const el = h("span", "strand");
  const { anchor, head } = ctx.selection;
  const hasCaret = samePath(path, head.path);
  const hasAnchor = samePath(path, anchor.path);
  const { range } = ctx;
  const hasRange = range.kind === "strand" && samePath(path, range.path);
  if (hasCaret) el.classList.add("caret-strand");
  if (strand.length === 0) el.classList.add("empty");
  /** The anchor marker and the caret, where they're at gap `gap`. */
  const markers = (gap: number) => {
    if (hasAnchor && anchor.gap === gap) el.append(h("span", "anchor"));
    if (hasCaret && head.gap === gap) el.append(h("span", "caret"));
  };
  strand.forEach((bead, i) => {
    markers(i);
    const beadEl = renderBead(bead, i, path, ctx);
    if (hasRange && i >= range.start && i < range.end) {
      beadEl.classList.add("in-range");
    }
    el.append(beadEl);
  });
  markers(strand.length);
  return el;
}

function renderBead(
  bead: Bead,
  index: number,
  path: PathStep[],
  ctx: Context,
): HTMLElement {
  const el = h("span", `bead bead-${bead.type}`);
  el.dataset.label = bead.type;
  el.title = `bead ${index}: ${bead.type}`;

  /** A slot of this bead: its strand in a box, or a ghost if absent. */
  const slot = (address: SlotAddress, strand: Strand | null | undefined) => {
    const label = slotLabel(address);
    if (!strand) {
      const ghost = h("span", "slot absent");
      ghost.dataset.label = `${label} (absent)`;
      ghost.title = `${label} (absent)`;
      return ghost;
    }
    const box = h("span", "slot");
    const { range } = ctx;
    if (
      range.kind === "slots" &&
      range.bead === index &&
      samePath(range.path, path) &&
      range.slots.some((s) => sameKeys(s, address))
    ) {
      box.classList.add("in-range");
    }
    box.dataset.label = label;
    box.title = label;
    box.append(
      renderStrand(strand, [...path, { bead: index, ...address }], ctx),
    );
    return box;
  };
  const named = (name: string) =>
    slot({ slot: name }, bead.slots[name] as Strand | null);
  const items = (array: string) =>
    (bead.slots[array] as SlotArrayItem[]).map(
      (item, i) => (name: string) =>
        slot({ array, item: i, slot: name }, item[name]),
    );

  const draw = renderers[bead.type];
  if (draw) {
    draw(el, { bead, named, items, slot });
  } else {
    const type = ctx.beadTypes.find((t) => t.name === bead.type);
    if (type) el.append(renderLayout(type.layout, bead.slots, slot));
    else el.append(text("?", "unknown"));
  }
  return el;
}

interface Parts {
  bead: Bead;
  named: (name: string) => HTMLElement;
  items: (array: string) => ((name: string) => HTMLElement)[];
  slot: (
    address: SlotAddress,
    strand: Strand | null | undefined,
  ) => HTMLElement;
}

const separators: Record<string, string> = {
  ",": ",",
  ";": ";",
  space: "",
  if: "if",
};

const accentMarks: Record<string, string> = { hat: "^", tilde: "~", bar: "‾" };

const renderers: Record<string, (el: HTMLElement, parts: Parts) => void> = {
  char(el, { bead }) {
    const value = String(bead.properties.value);
    el.classList.add(
      /^\p{L}$/u.test(value) && !/^[πℚ]$/u.test(value)
        ? "var"
        : /^[=+\-±<>≤≥→∈×·]$/u.test(value)
          ? "op"
          : "sym",
    );
    el.textContent = value === "-" ? "−" : value;
  },

  fraction(el, { named }) {
    el.append(
      wrap(
        "frac",
        named("numerator"),
        h("span", "frac-bar"),
        named("denominator"),
      ),
    );
  },

  subsup(el, { bead, named }) {
    const { sup, sub } = bead.slots;
    const cls =
      sup && sub ? "both" : sup ? "only-sup" : sub ? "only-sub" : "none";
    el.append(wrap(`scripts ${cls}`, named("sup"), named("sub")));
  },

  radical(el, { named }) {
    el.append(
      wrap("radical-index", named("index")),
      text("√", "radix"),
      wrap("radicand", named("radicand")),
    );
  },

  matrix(el, { bead, slot }) {
    const rows = bead.slots.cells as SlotArrayItem[][];
    const grid = h("span", "grid");
    grid.style.gridTemplateColumns = `repeat(${rows[0]?.length ?? 1}, auto)`;
    rows.forEach((cells, r) =>
      cells.forEach((cell, c) =>
        grid.append(
          slot({ array: "cells", row: r, col: c, slot: "entry" }, cell.entry),
        ),
      ),
    );
    el.append(delim("square-l"), grid, delim("square-r"));
  },

  sum: bigOp("Σ"),
  integral: bigOp("∫"),
  limit: bigOp("lim"),

  accent(el, { bead, named }) {
    const mark = accentMarks[String(bead.properties.style)] ?? "?";
    el.append(wrap("accent", text(mark, "accent-mark"), named("base")));
  },

  piecewise: cases,
  piecewiseOptionalCond: cases,

  system(el, { items }) {
    const col = h("span", "stack");
    for (const item of items("equations")) col.append(item("equation"));
    el.append(delim("brace"), col);
  },

  prescript(el, { bead, named }) {
    const { presup, presub } = bead.slots;
    const cls =
      presup && presub
        ? "both"
        : presup
          ? "only-sup"
          : presub
            ? "only-sub"
            : "none";
    el.append(
      wrap(`scripts pre ${cls}`, named("presup"), named("presub")),
      named("base"),
    );
  },

  tuple(el, { items }) {
    el.append(delim("paren-l"));
    items("entries").forEach((item, i) => {
      if (i > 0) el.append(text(",", "sym comma"));
      el.append(item("entry"));
    });
    el.append(delim("paren-r"));
  },

  longDivision(el, { named }) {
    const grid = h("span", "long-division");
    grid.append(
      h("span", "ld-spacer"),
      wrap("ld-quotient", named("quotient")),
      wrap("ld-divisor", named("divisor")),
      wrap("ld-dividend", named("dividend")),
    );
    el.append(grid);
  },
};

function bigOp(glyph: string) {
  return (el: HTMLElement, { named }: Parts) => {
    el.append(
      wrap(
        "big-op",
        wrap("limit", named("upper")),
        text(glyph, "big-op-glyph"),
        wrap("limit", named("lower")),
      ),
    );
  };
}

function cases(el: HTMLElement, { bead, items }: Parts) {
  const sep = separators[String(bead.properties.separator)] ?? "";
  const grid = h("span", "cases");
  for (const item of items("cases")) {
    const condition = item("condition");
    const sepEl = text(sep, "case-sep");
    if (condition.classList.contains("absent")) sepEl.classList.add("faded");
    grid.append(item("value"), sepEl, condition);
  }
  el.append(delim("brace"), grid);
}

/** Draws a bead type with no renderer straight from its layout. */
function renderLayout(
  node: LayoutNode,
  slots: Record<string, unknown>,
  slot: Parts["slot"],
): HTMLElement {
  switch (node.kind) {
    case "slot":
      return slot({ slot: node.name }, slots[node.name] as Strand | null);
    case "row":
    case "col": {
      const el = h("span", node.kind === "row" ? "layout-row" : "stack");
      for (const child of node.children) {
        el.append(renderLayout(child, slots, slot));
      }
      return el;
    }
    case "rowArray":
    case "colArray": {
      const el = h("span", node.kind === "rowArray" ? "layout-row" : "stack");
      (slots[node.name] as SlotArrayItem[]).forEach((item, i) =>
        el.append(
          renderLayout(node.template, item, (address, strand) =>
            slot(
              { array: node.name, item: i, ...address } as SlotAddress,
              strand,
            ),
          ),
        ),
      );
      return el;
    }
    case "grid": {
      const rows = slots[node.name] as SlotArrayItem[][];
      const el = h("span", "grid");
      el.style.gridTemplateColumns = `repeat(${rows[0]?.length ?? 1}, auto)`;
      rows.forEach((cells, r) =>
        cells.forEach((cell, c) =>
          el.append(
            renderLayout(node.template, cell, (address, strand) =>
              slot(
                { array: node.name, row: r, col: c, ...address } as SlotAddress,
                strand,
              ),
            ),
          ),
        ),
      );
      return el;
    }
  }
}

function slotLabel(address: SlotAddress): string {
  if ("row" in address) {
    return `${address.array}[${address.row},${address.col}].${address.slot}`;
  }
  if ("item" in address) {
    return `${address.array}[${address.item}].${address.slot}`;
  }
  return address.slot;
}

/** Writes a selection the way the fixtures' helpers build it. */
export function formatSelection(selection: Selection): string {
  const { anchor, head } = selection;
  if (samePosition(anchor, head)) {
    return `caret(${formatArgs(head)})`;
  }
  return `select(at(${formatArgs(anchor)}), at(${formatArgs(head)}))`;
}

/** Writes a range the way the fixtures' helpers build it. */
export function formatRange(range: Range): string {
  const path = formatSteps(range.path);
  if (range.kind === "strand") {
    const { start, end, direction } = range;
    return `range(${[start, end, `"${direction}"`, ...path].join(", ")})`;
  }
  const { horizontal, vertical } = range.direction;
  const direction = [
    horizontal && `horizontal: "${horizontal}"`,
    vertical && `vertical: "${vertical}"`,
  ].filter(Boolean);
  const slots = formatSteps(
    range.slots.map((address) => ({ bead: range.bead, ...address })),
  );
  return `slotRange(${[`{ ${direction.join(", ")} }`, `[${slots.join(", ")}]`, ...path].join(", ")})`;
}

/** A position's gap and path steps, as the fixtures' helpers take them. */
function formatArgs(position: Position): string {
  return [position.gap, ...formatSteps(position.path)].join(", ");
}

function formatSteps(path: readonly PathStep[]): string[] {
  return path.map((s) =>
    "row" in s
      ? `inCell(${s.bead}, "${s.array}", ${s.row}, ${s.col}, "${s.slot}")`
      : "item" in s
        ? `inItem(${s.bead}, "${s.array}", ${s.item}, "${s.slot}")`
        : `inSlot(${s.bead}, "${s.slot}")`,
  );
}

export function sameSelection(a: Selection, b: Selection): boolean {
  return samePosition(a.anchor, b.anchor) && samePosition(a.head, b.head);
}

function samePosition(a: Position, b: Position): boolean {
  return a.gap === b.gap && samePath(a.path, b.path);
}

function samePath(a: readonly PathStep[], b: readonly PathStep[]): boolean {
  return a.length === b.length && a.every((step, i) => sameKeys(step, b[i]));
}

/** Whether two path steps, or two slot addresses, name the same thing. */
function sameKeys(a: object, b: object): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(
    (k) =>
      (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k],
  );
}

function h(tag: string, className: string): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  return el;
}

function text(content: string, className: string): HTMLElement {
  const el = h("span", className);
  el.textContent = content;
  return el;
}

function wrap(className: string, ...children: HTMLElement[]): HTMLElement {
  const el = h("span", className);
  el.append(...children);
  return el;
}

function delim(kind: string): HTMLElement {
  return h("span", `delim ${kind}`);
}

/** Writes a step's selection, and its range when there is one to check. */
export function formatStep(selection: Selection, range?: Range): string {
  const written = formatSelection(selection);
  return range ? `${written}, ${formatRange(range)}` : written;
}

/**
 * Writes contents out on one line: a char as its value, and any other bead
 * as its bead type's name and its present slots, as in
 * `fraction{numerator: 2x, denominator: y}`.
 */
export function formatContents(strand: Strand): string {
  return strand.map(formatBead).join("");
}

function formatBead(bead: Bead): string {
  if (bead.type === "char") return String(bead.properties.value);
  const slots = Object.entries(bead.slots)
    .filter(([, contents]) => contents !== null)
    .map(([name, contents]) => `${name}: ${formatSlotContents(contents)}`);
  return `${bead.type}{${slots.join(", ")}}`;
}

/** A slot's strand, or a slot array's items, or one item or row of them. */
function formatSlotContents(contents: unknown): string {
  if (!Array.isArray(contents)) {
    const slots = Object.entries(contents as SlotArrayItem)
      .filter(([, strand]) => strand)
      .map(([name, strand]) => `${name}: ${formatContents(strand!)}`);
    return `{${slots.join(", ")}}`;
  }
  const strand = contents.length > 0 && "type" in contents[0];
  if (strand) return formatContents(contents as Strand);
  return `[${contents.map(formatSlotContents).join(", ")}]`;
}
