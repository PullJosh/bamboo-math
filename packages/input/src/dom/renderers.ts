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
} from "../bead-types.js";
import {
  defineRenderer,
  h,
  slot,
  type ElementDescription,
  type SlotAddressOf,
} from "./renderer.js";

// The built-in bead renderers, defined with the same public `defineRenderer`,
// `h` and `slot` bead type authors use. Their classes are styled by
// `renderers.css`.

/**
 * A stretchy sign: an SVG that fills the box the layout gives it, with
 * `preserveAspectRatio="none"` and strokes that don't scale with it.
 * `renderers.css` styles `.math-sign`.
 */
function sign(
  className: string,
  viewBox: string,
  ...paths: { d: string; class?: string }[]
) {
  return h(
    "svg",
    {
      class: `math-sign ${className}`,
      viewBox,
      preserveAspectRatio: "none",
      "aria-hidden": "true",
    },
    ...paths.map((path) =>
      h("path", { ...path, "vector-effect": "non-scaling-stroke" }),
    ),
  );
}

/** Draws a character as text. */
export const charRenderer = defineRenderer(char, (bead) =>
  h("span", { class: "math-char" }, bead.properties.value),
);

/** Draws a numerator over a denominator. */
export const fractionRenderer = defineRenderer(fraction, () =>
  h(
    "span",
    { class: "math-fraction" },
    slot("numerator", { class: "math-fraction-numerator" }),
    slot("denominator", { class: "math-fraction-denominator" }),
  ),
);

/**
 * Draws a superscript over a subscript. A subsup with only one of them gets a
 * class saying which, so it can sit higher or lower.
 */
export const subsupRenderer = defineRenderer(subsup, (bead) => {
  const { sup, sub } = bead.slots;
  const only = sup && !sub ? " math-subsup-sup-only" : "";
  const onlySub = sub && !sup ? " math-subsup-sub-only" : "";
  return h(
    "span",
    { class: `math-subsup${only}${onlySub}` },
    slot("sup", { class: "math-subsup-sup" }),
    slot("sub", { class: "math-subsup-sub" }),
  );
});

/** Draws a radical sign over the radicand, with the index before it. */
export const radicalRenderer = defineRenderer(radical, () =>
  h(
    "span",
    { class: "math-radical" },
    slot("index", { class: "math-radical-index" }),
    sign(
      "math-radical-sign",
      "0 0 10 20",
      { d: "M0.5 12.4 L2.3 11.2 L4.8 19.5 L10 0" },
      { d: "M2.3 11.2 L4.8 19.5", class: "math-sign-heavy" },
    ),
    slot("radicand", { class: "math-radical-radicand" }),
  ),
);

/** Draws a grid of entries between square brackets. */
export const matrixRenderer = defineRenderer(matrix, (bead) => {
  const { rows, cols } = bead.slots.cells;
  const entries = Array.from({ length: rows * cols }, (_, i) =>
    slot(
      {
        array: "cells",
        row: Math.floor(i / cols),
        col: i % cols,
        slot: "entry",
      },
      { class: "math-matrix-entry" },
    ),
  );
  return h(
    "span",
    { class: "math-matrix" },
    h("span", { class: "math-matrix-bracket math-matrix-bracket-left" }),
    h(
      "span",
      {
        class: "math-matrix-cells",
        style: `grid-template-columns: repeat(${cols}, auto)`,
      },
      ...entries,
    ),
    h("span", { class: "math-matrix-bracket math-matrix-bracket-right" }),
  );
});

/** The built-in bead types drawn as a sign with limits above and below. */
type BigOperator = typeof sum | typeof integral | typeof limit;

/**
 * A big operator's sign, with its upper limit above and lower one below. Slot
 * names are checked against the big operators' layout, as `defineRenderer`
 * checks them.
 */
function bigOperator(
  name: BigOperator["name"],
  sign: string,
): ElementDescription<SlotAddressOf<BigOperator["layout"]>> {
  return h(
    "span",
    { class: `math-${name}` },
    slot("upper", { class: `math-${name}-upper` }),
    h("span", { class: `math-${name}-sign` }, sign),
    slot("lower", { class: `math-${name}-lower` }),
  );
}

/** Draws a summation sign with its limits above and below. */
export const sumRenderer = defineRenderer(sum, () => bigOperator("sum", "∑"));

/** Draws an integral sign with its limits above and below. */
export const integralRenderer = defineRenderer(integral, () =>
  bigOperator("integral", "∫"),
);

/** Draws "lim" with what's above and below it. */
export const limitRenderer = defineRenderer(limit, () =>
  bigOperator("limit", "lim"),
);

/** A left brace, as a path in a 10×100 box. */
const brace =
  "M9 1 C5 1 5 3 5 8 L5 42 C5 47 4 50 1 50 C4 50 5 53 5 58 L5 92 C5 97 5 99 9 99";

const piecewiseSeparators = { ",": ",", ";": ";", space: "", if: "if" };

/**
 * Draws a brace before a column of cases, each a value, the separator, and a
 * condition.
 */
export const piecewiseRenderer = defineRenderer(piecewise, (bead) => {
  const separator = piecewiseSeparators[bead.properties.separator];
  const cases = Array.from({ length: bead.slots.cases }, (_, item) => [
    slot(
      { array: "cases", item, slot: "value" },
      { class: "math-piecewise-value" },
    ),
    h("span", { class: "math-piecewise-separator" }, separator),
    slot(
      { array: "cases", item, slot: "condition" },
      { class: "math-piecewise-condition" },
    ),
  ]).flat();
  return h(
    "span",
    { class: "math-piecewise" },
    sign("math-piecewise-brace", "0 0 10 100", { d: brace }),
    h("span", { class: "math-piecewise-cases" }, ...cases),
  );
});

/** Draws a brace before a column of equations. */
export const systemRenderer = defineRenderer(system, (bead) =>
  h(
    "span",
    { class: "math-system" },
    sign("math-system-brace", "0 0 10 100", { d: brace }),
    h(
      "span",
      { class: "math-system-equations" },
      ...Array.from({ length: bead.slots.equations }, (_, item) =>
        slot(
          { array: "equations", item, slot: "equation" },
          { class: "math-system-equation" },
        ),
      ),
    ),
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
