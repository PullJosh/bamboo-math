import {
  accent,
  longDivision,
  piecewiseOptionalCond,
  prescript,
  tuple,
} from "@math-libraries/input/fixtures";
import {
  defaultRenderers,
  defineRenderer,
  h,
  slot,
} from "@math-libraries/input/dom";

// Bead renderers for the fixtures' custom bead types, shared by every
// framework's Examples page. `renderers.css` styles their classes. The
// fixtures themselves stay free of the DOM.

const accentMarks = { hat: "^", tilde: "~", bar: "‾" };

/** Draws the accent's mark over its base. */
export const accentRenderer = defineRenderer(accent, (bead) =>
  h(
    "span",
    { class: "fixture-accent" },
    h(
      "span",
      { class: "fixture-accent-mark" },
      accentMarks[bead.properties.style],
    ),
    slot("base", { class: "fixture-accent-base" }),
  ),
);

const separators = { ",": ",", ";": ";", space: "", if: "if" };

/**
 * Draws cases as the built-in piecewise renderer does, styled by its classes.
 * A case without a condition still shows the separator.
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
    return h(
      "span",
      { class: "math-piecewise" },
      h("span", { class: "math-piecewise-brace" }),
      h("span", { class: "math-piecewise-cases" }, ...cases),
    );
  },
);

/** Draws the prescripts, superscript over subscript, before the base. */
export const prescriptRenderer = defineRenderer(prescript, () =>
  h(
    "span",
    { class: "fixture-prescript" },
    h(
      "span",
      { class: "fixture-prescript-scripts" },
      slot("presup", { class: "fixture-prescript-sup" }),
      slot("presub", { class: "fixture-prescript-sub" }),
    ),
    slot("base", { class: "fixture-prescript-base" }),
  ),
);

/**
 * A parenthesis that stretches to its row, as the built-in radical sign and
 * braces do: an SVG with `preserveAspectRatio="none"` and a stroke that
 * doesn't scale. `renderers.css` styles it.
 */
const paren = (side: "left" | "right") =>
  h(
    "svg",
    {
      class: `fixture-tuple-paren fixture-tuple-paren-${side}`,
      viewBox: "0 0 10 100",
      preserveAspectRatio: "none",
      "aria-hidden": "true",
    },
    h("path", {
      d: side === "left" ? "M9 1 Q1 50 9 99" : "M1 1 Q9 50 1 99",
      "vector-effect": "non-scaling-stroke",
    }),
  );

/** Draws the entries between parentheses, separated by commas. */
export const tupleRenderer = defineRenderer(tuple, (bead) =>
  h(
    "span",
    { class: "fixture-tuple" },
    paren("left"),
    ...Array.from({ length: bead.slots.entries }, (_, item) => [
      ...(item > 0 ? [h("span", { class: "fixture-tuple-comma" }, ",")] : []),
      slot(
        { array: "entries", item, slot: "entry" },
        { class: "fixture-tuple-entry" },
      ),
    ]).flat(),
    paren("right"),
  ),
);

/**
 * Draws the quotient over the dividend, with the divisor to the left. The
 * divisor and dividend are the last line, so they give the bead's baseline.
 */
export const longDivisionRenderer = defineRenderer(longDivision, () =>
  h(
    "span",
    { class: "fixture-long-division" },
    slot("quotient", { class: "fixture-long-division-quotient" }),
    h(
      "span",
      { class: "fixture-long-division-line" },
      slot("divisor", { class: "fixture-long-division-divisor" }),
      slot("dividend", { class: "fixture-long-division-dividend" }),
    ),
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
