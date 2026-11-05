import {
  char,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
} from "@math-libraries/beads";
import {
  barShape,
  beside,
  braceShape,
  bracketShape,
  cells,
  mark,
  radicalShape,
  stack,
} from "../drawing.js";
import {
  defineRenderer,
  h,
  renderSlot,
  type ElementDescription,
  type SlotAddressOf,
} from "../renderer.js";

// The built-in bead renderers, defined with the same public `defineRenderer`,
// `h`, `renderSlot` and drawing helpers bead type authors use (ADR 0025). Their
// classes are styled by `renderers.css`.

/** Draws a character as text. */
export const charRenderer = defineRenderer(char, (bead) =>
  h("span", { class: "math-char" }, bead.properties.value),
);

/**
 * Draws a numerator over a bar over a denominator. The baseline is the
 * bottom of the numerator, the top of the bar, raised so the bar's middle
 * is on the math axis.
 */
export const fractionRenderer = defineRenderer(fraction, () =>
  stack(
    [
      renderSlot("numerator", {
        size: "fraction",
        class: "math-fraction-numerator",
      }),
      mark(barShape),
      renderSlot("denominator", {
        size: "fraction",
        class: "math-fraction-denominator",
      }),
    ],
    {
      baseline: { index: 0, at: "below" },
      raise: "calc(0.5ex + var(--math-input-mark-thickness) / 2)",
      class: "math-fraction",
    },
  ),
);

/**
 * Draws a superscript over a subscript, on the subscript's baseline,
 * lowered. A lone superscript is anchored by its bottom and a lone subscript
 * by its top, as TeX does, so tall scripts clear the base. The offsets are
 * fixed: a subsup can't see the bead before it, so it can't clear a tall
 * base.
 */
export const subsupRenderer = defineRenderer(subsup, (bead) => {
  const { sup, sub } = bead.slots;
  const options = { align: "start", class: "math-subsup" } as const;
  if (sup && sub) {
    return stack(
      [
        renderSlot("sup", { size: "script", class: "math-subsup-sup" }),
        renderSlot("sub", { size: "script", class: "math-subsup-sub" }),
      ],
      {
        ...options,
        baseline: { index: 1, at: "baseline" },
        raise: "calc(-1 * var(--math-subsup-drop, 0.55ex))",
      },
    );
  }
  if (sub) {
    return stack(
      [renderSlot("sub", { size: "script", class: "math-subsup-sub" })],
      {
        ...options,
        baseline: { index: 0, at: "above" },
        raise: "var(--math-subscript-raise, 0.8ex)",
      },
    );
  }
  // With neither script, there's nothing to draw.
  if (!sup) return h("span", { class: "math-subsup" });
  return stack(
    [renderSlot("sup", { size: "script", class: "math-subsup-sup" })],
    {
      ...options,
      baseline: { index: 0, at: "below" },
      raise: "var(--math-superscript-raise, 0.5ex)",
    },
  );
});

/**
 * Draws a radical sign beside the radicand, which gives the baseline, with
 * the index tucked into the sign's crook.
 */
export const radicalRenderer = defineRenderer(radical, () =>
  beside(
    [
      renderSlot("index", { size: "script", class: "math-radical-index" }),
      mark(radicalShape),
      renderSlot("radicand", { class: "math-radical-radicand" }),
    ],
    { class: "math-radical" },
  ),
);

/** Draws a grid of entries between square brackets. */
export const matrixRenderer = defineRenderer(matrix, (bead) => {
  const { rows, cols } = bead.slots.cells;
  const entries = Array.from({ length: rows * cols }, (_, i) =>
    renderSlot(
      {
        array: "cells",
        row: Math.floor(i / cols),
        col: i % cols,
        slot: "entry",
      },
      { class: "math-matrix-entry" },
    ),
  );
  return beside(
    [
      mark(bracketShape),
      cells(entries, { columns: cols, class: "math-matrix-cells" }),
      mark(bracketShape, { side: "end" }),
    ],
    { class: "math-matrix" },
  );
});

/** The built-in bead types drawn as a sign with limits above and below. */
type BigOperator = typeof sum | typeof limit;

/**
 * A big operator: its upper limit, its sign and its lower limit, on the
 * sign's baseline, lowered by `drop` if given. Slot names are checked
 * against the big operators' layout, as `defineRenderer` checks them.
 */
function bigOperator(
  name: BigOperator["name"],
  sign: string,
  drop?: string,
): ElementDescription<SlotAddressOf<BigOperator["layout"]>> {
  return stack(
    [
      renderSlot("upper", { size: "script", class: `math-${name}-upper` }),
      h("span", { class: `math-${name}-sign` }, sign),
      renderSlot("lower", { size: "script", class: `math-${name}-lower` }),
    ],
    {
      baseline: { index: 1, at: "baseline" },
      raise: drop && `calc(-1 * var(--math-${name}-drop, ${drop}))`,
      class: `math-${name}`,
    },
  );
}

/** Draws a summation sign with its limits above and below. */
export const sumRenderer = defineRenderer(sum, () =>
  bigOperator("sum", "∑", "0.35em"),
);

/**
 * Draws a narrowed integral sign, lowered, with its limits beside it, as
 * MathQuill does. The limits hang on an empty line on the baseline: the
 * upper raised in it, by the sign's top, and the lower below it, tucked
 * under the sign. Neither limit moves the other, unless the upper reaches
 * below the line.
 */
export const integralRenderer = defineRenderer(integral, (bead) => {
  const { upper, lower } = bead.slots;
  const sign = stack([h("span", { class: "math-integral-glyph" }, "∫")], {
    baseline: { index: 0, at: "baseline" },
    raise: "calc(-1 * var(--math-integral-drop, 0.32em))",
    align: "start",
    class: "math-integral-sign",
  });
  if (!upper && !lower) return beside([sign], { class: "math-integral" });
  const line = h(
    "span",
    { class: "math-integral-line" },
    "\u200b",
    ...(upper
      ? [renderSlot("upper", { size: "script", class: "math-integral-upper" })]
      : []),
  );
  const limits = stack(
    [
      line,
      renderSlot("lower", { size: "script", class: "math-integral-lower" }),
    ],
    {
      baseline: { index: 0, at: "baseline" },
      align: "start",
      class: "math-integral-limits",
    },
  );
  return beside([sign, limits], { class: "math-integral" });
});

/** Draws "lim" with what's above and below it. */
export const limitRenderer = defineRenderer(limit, () =>
  bigOperator("limit", "lim"),
);

const piecewiseSeparators = { ",": ",", ";": ";", space: "", if: "if" };

/**
 * Draws a brace before a column of cases, each a value, the separator, and a
 * condition.
 */
export const piecewiseRenderer = defineRenderer(piecewise, (bead) => {
  const separator = piecewiseSeparators[bead.properties.separator];
  const cases = Array.from({ length: bead.slots.cases }, (_, item) => [
    renderSlot(
      { array: "cases", item, slot: "value" },
      { class: "math-piecewise-value" },
    ),
    h("span", { class: "math-piecewise-separator" }, separator),
    renderSlot(
      { array: "cases", item, slot: "condition" },
      { class: "math-piecewise-condition" },
    ),
  ]).flat();
  return beside(
    [
      mark(braceShape, { class: "math-piecewise-brace" }),
      cells(cases, {
        columns: 3,
        align: "start",
        class: "math-piecewise-cases",
      }),
    ],
    { class: "math-piecewise" },
  );
});

/** Draws a brace before a column of equations. */
export const systemRenderer = defineRenderer(system, (bead) =>
  beside(
    [
      mark(braceShape, { class: "math-system-brace" }),
      cells(
        Array.from({ length: bead.slots.equations }, (_, item) =>
          renderSlot(
            { array: "equations", item, slot: "equation" },
            { class: "math-system-equation" },
          ),
        ),
        { columns: 1, align: "start", class: "math-system-equations" },
      ),
    ],
    { class: "math-system" },
  ),
);

/** Every built-in bead renderer, keyed by bead type name. */
export const defaultRenderers = {
  char: charRenderer,
  fraction: fractionRenderer,
  subsup: subsupRenderer,
  radical: radicalRenderer,
  matrix: matrixRenderer,
  sum: sumRenderer,
  integral: integralRenderer,
  limit: limitRenderer,
  piecewise: piecewiseRenderer,
  system: systemRenderer,
} as const;
