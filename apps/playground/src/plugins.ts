import {
  accent,
  longDivision,
  piecewiseOptionalCond,
  prescript,
  tuple,
} from "@math-libraries/input/fixtures";
import {
  beside,
  braceShape,
  cells,
  defaultRenderers,
  defineRenderer,
  h,
  mark,
  parenShape,
  slot,
  stack,
} from "@math-libraries/input/dom";

// Bead renderers for the fixtures' custom bead types, shared by every
// framework's Examples page, built with the same drawing helpers as the
// built-ins (ADR 0025). `renderers.css` styles their classes. The fixtures
// themselves stay free of the DOM.

const accentMarks = { hat: "^", tilde: "~", bar: "‾" };

/** Draws the accent's mark over its base, on the base's baseline. */
export const accentRenderer = defineRenderer(accent, (bead) =>
  stack(
    [
      h(
        "span",
        { class: "fixture-accent-mark" },
        accentMarks[bead.properties.style],
      ),
      slot("base", { class: "fixture-accent-base" }),
    ],
    { baseline: { index: 1, at: "baseline" }, class: "fixture-accent" },
  ),
);

const separators = { ",": ",", ";": ";", space: "", if: "if" };

/**
 * Draws cases as the built-in piecewise renderer does, styled by its classes.
 * A case without a condition still shows the separator, and its condition's
 * cell is left empty.
 */
export const piecewiseOptionalCondRenderer = defineRenderer(
  piecewiseOptionalCond,
  (bead) => {
    const separator = separators[bead.properties.separator];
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
  },
);

/**
 * Draws the prescripts, superscript over subscript, before the base. The
 * scripts sit on the subscript's baseline, lowered, against the base.
 */
export const prescriptRenderer = defineRenderer(prescript, () =>
  beside(
    [
      stack(
        [
          slot("presup", { size: "script", class: "fixture-prescript-sup" }),
          slot("presub", { size: "script", class: "fixture-prescript-sub" }),
        ],
        {
          baseline: { index: 1, at: "baseline" },
          raise: "calc(-1 * var(--fixture-prescript-drop, 0.55ex))",
          align: "end",
          class: "fixture-prescript-scripts",
        },
      ),
      slot("base", { class: "fixture-prescript-base" }),
    ],
    { class: "fixture-prescript" },
  ),
);

/** Draws the entries between parentheses, separated by commas. */
export const tupleRenderer = defineRenderer(tuple, (bead) =>
  beside(
    [
      mark(parenShape),
      ...Array.from({ length: bead.slots.entries }, (_, item) => [
        ...(item > 0 ? [h("span", { class: "fixture-tuple-comma" }, ",")] : []),
        slot(
          { array: "entries", item, slot: "entry" },
          { class: "fixture-tuple-entry" },
        ),
      ]).flat(),
      mark(parenShape, { side: "end" }),
    ],
    { class: "fixture-tuple" },
  ),
);

/**
 * Draws the quotient over the divisor and the dividend, on the dividend's
 * baseline, with the quotient against the right edge.
 */
export const longDivisionRenderer = defineRenderer(longDivision, () =>
  stack(
    [
      slot("quotient", { class: "fixture-long-division-quotient" }),
      beside([
        slot("divisor", { class: "fixture-long-division-divisor" }),
        slot("dividend", { class: "fixture-long-division-dividend" }),
      ]),
    ],
    {
      baseline: { index: 1, at: "baseline" },
      align: "end",
      class: "fixture-long-division",
    },
  ),
);

/** The playground's bead renderers: the built-ins and the fixtures' ones. */
export const renderers = {
  ...defaultRenderers,
  accent: accentRenderer,
  piecewiseOptionalCond: piecewiseOptionalCondRenderer,
  prescript: prescriptRenderer,
  tuple: tupleRenderer,
  longDivision: longDivisionRenderer,
};
