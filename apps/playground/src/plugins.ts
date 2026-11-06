import {
  beside,
  braceShape,
  cells,
  defaults,
  defineBead,
  definePlugin,
  h,
  mark,
  parenShape,
  renderSlot as slot,
  resolvePlugins,
  stack,
  type InputConfig,
} from "@math-libraries/input";
import {
  accent,
  longDivision,
  piecewiseOptionalCond,
  prescript,
  tuple,
} from "@math-libraries/input/fixtures";

// The fixtures' custom bead types as a plugin, drawn with the same helpers as
// the built-ins (ADR 0025) and read aloud by name only, so beads are read in
// the generic form ("Start accent, x, End accent"). `fixtures.css` is its
// stylesheet. The fixtures themselves stay free of drawing and reading.

const accentMarks = { hat: "^", tilde: "~", bar: "‾" };

/** Draws the accent's mark over its base, on the base's baseline. */
const accentBead = defineBead({
  ...accent,
  render: (bead) =>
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
  read: { name: "accent", slots: { base: { name: "base" } } },
});

const separators = { ",": ",", ";": ";", space: "", if: "if" };

/**
 * Draws cases as the built-in piecewise bead does, with its own classes. A
 * case without a condition still shows the separator, and its condition's
 * cell is left empty.
 */
const piecewiseOptionalCondBead = defineBead({
  ...piecewiseOptionalCond,
  render: (bead) => {
    const separator = separators[bead.properties.separator];
    const cases = Array.from({ length: bead.slots.cases }, (_, item) => [
      slot(
        { array: "cases", item, slot: "value" },
        { class: "fixture-piecewise-value" },
      ),
      h("span", { class: "fixture-piecewise-separator" }, separator),
      slot(
        { array: "cases", item, slot: "condition" },
        { class: "fixture-piecewise-condition" },
      ),
    ]).flat();
    return beside(
      [
        mark(braceShape, { class: "fixture-piecewise-brace" }),
        cells(cases, {
          columns: 3,
          align: "start",
          class: "fixture-piecewise-cases",
        }),
      ],
      { class: "fixture-piecewise" },
    );
  },
  read: {
    name: "piecewise",
    slots: {
      value: { name: "value" },
      condition: { name: "condition", short: "cond" },
    },
    arrays: { cases: { item: "Case" } },
  },
});

/**
 * Draws the prescripts, superscript over subscript, before the base. The
 * scripts sit on the subscript's baseline, lowered, against the base.
 */
const prescriptBead = defineBead({
  ...prescript,
  render: () =>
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
  read: {
    name: "prescript",
    slots: {
      presup: { name: "pre-superscript", short: "presup" },
      presub: { name: "pre-subscript", short: "presub" },
      base: { name: "base" },
    },
  },
});

/** Draws the entries between parentheses, separated by commas. */
const tupleBead = defineBead({
  ...tuple,
  render: (bead) =>
    beside(
      [
        mark(parenShape),
        ...Array.from({ length: bead.slots.entries }, (_, item) => [
          ...(item > 0
            ? [h("span", { class: "fixture-tuple-comma" }, ",")]
            : []),
          slot(
            { array: "entries", item, slot: "entry" },
            { class: "fixture-tuple-entry" },
          ),
        ]).flat(),
        mark(parenShape, { side: "end" }),
      ],
      { class: "fixture-tuple" },
    ),
  read: {
    name: "tuple",
    slots: { entry: { name: "entry" } },
    arrays: { entries: { item: "Entry" } },
  },
});

/**
 * Draws the quotient over the divisor and the dividend, on the dividend's
 * baseline, with the quotient against the right edge.
 */
const longDivisionBead = defineBead({
  ...longDivision,
  render: () =>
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
  read: {
    name: "long division",
    slots: {
      quotient: { name: "quotient" },
      divisor: { name: "divisor" },
      dividend: { name: "dividend" },
    },
  },
});

/** The fixtures' custom bead types, which no shorthand or key makes. */
export const fixtures = definePlugin("playground/fixtures", () => ({
  beads: [
    accentBead,
    piecewiseOptionalCondBead,
    prescriptBead,
    tupleBead,
    longDivisionBead,
  ],
  stylesheet: "--playground-plugin-fixtures",
}));

/**
 * The playground's plugins: the built-ins and the fixtures'. Made once, so
 * every input gets the same list (an adapter compares it by identity).
 */
export const plugins = [defaults(), fixtures()] as const;

/** What the playground's plugins resolve to, for running key presses. */
export const config: InputConfig = resolvePlugins(plugins);
