import { defaultGrammar, resolveGrammar } from "@bamboo-math/strands";
import { defaults } from "../presets/defaults.js";
import type { InputConfig } from "../config.js";
import { defineBead } from "../define-bead.js";
import {
  definePlugin,
  resolvePlugins,
  type PluginContents,
  type UntypedOverrides,
} from "../plugin.js";
import { h, renderSlot } from "../renderer.js";
import {
  accent,
  customFormatPieces,
  longDivision,
  piecewiseOptionalCond,
  prescript,
  tuple,
} from "./bead-types.js";

// The fixtures' custom bead types as a plugin, for tests that mix them with
// the built-ins the way an input author would (ADR 0029). They're read by
// name only, as the Scenarios' expected announcements are written, so beads
// are read in the generic form, and drawn plainly: each slot in a span.

const accentBead = defineBead({
  ...accent,
  render: () => h("span", { class: "fixture-accent" }, renderSlot("base")),
  read: { name: "accent", slots: { base: { name: "base" } } },
});

const piecewiseOptionalCondBead = defineBead({
  ...piecewiseOptionalCond,
  render: (bead) =>
    h(
      "span",
      { class: "fixture-piecewise" },
      ...Array.from({ length: bead.slots.cases }, (_, item) =>
        h(
          "span",
          renderSlot({ array: "cases", item, slot: "value" }),
          renderSlot({ array: "cases", item, slot: "condition" }),
        ),
      ),
    ),
  read: {
    name: "piecewise",
    slots: {
      value: { name: "value" },
      condition: { name: "condition", short: "cond" },
    },
    arrays: { cases: { item: "case" } },
  },
});

const prescriptBead = defineBead({
  ...prescript,
  render: () =>
    h(
      "span",
      { class: "fixture-prescript" },
      renderSlot("presup", { size: "script" }),
      renderSlot("presub", { size: "script" }),
      renderSlot("base"),
    ),
  read: {
    name: "prescript",
    slots: {
      presup: { name: "presuperscript", short: "presup" },
      presub: { name: "presubscript", short: "presub" },
      base: { name: "base" },
    },
  },
});

const tupleBead = defineBead({
  ...tuple,
  render: (bead) =>
    h(
      "span",
      { class: "fixture-tuple" },
      ...Array.from({ length: bead.slots.entries }, (_, item) =>
        renderSlot({ array: "entries", item, slot: "entry" }),
      ),
    ),
  read: {
    name: "tuple",
    slots: { entry: { name: "entry" } },
    arrays: { entries: { item: "entry" } },
  },
});

const longDivisionBead = defineBead({
  ...longDivision,
  render: () =>
    h(
      "span",
      { class: "fixture-long-division" },
      renderSlot("quotient"),
      renderSlot("divisor"),
      renderSlot("dividend"),
    ),
  read: {
    name: "long division",
    slots: {
      quotient: { name: "quotient", short: "quot" },
      divisor: { name: "divisor" },
      dividend: { name: "dividend" },
    },
  },
});

/** The bead types the fixtures add to the built-ins, with their readings. */
export const customBeads = [
  accentBead,
  piecewiseOptionalCondBead,
  prescriptBead,
  tupleBead,
  longDivisionBead,
] as const;

/**
 * The fixtures' custom bead types, which no shorthand or key makes. Put it
 * after `defaults()`.
 */
export const fixtureBeads = definePlugin("fixtures", () => ({
  beads: customBeads,
  formatPieces: customFormatPieces,
}));

/**
 * A config with `defaultGrammar()` added, as `createInput` adds it when it's
 * given no grammar (ADR 0031).
 */
export function withDefaultGrammar(config: InputConfig): InputConfig {
  return { ...config, grammar: resolveGrammar([defaultGrammar()]) };
}

/**
 * The config of `defaults()` and, after it so that it wins, a plugin
 * bringing `contents`, as a test's input is made: its own key handlers,
 * shorthands, bead types and so on, beside the built-ins, parsed with
 * `defaultGrammar()`.
 */
export function defaultsWith(contents: PluginContents = {}): InputConfig {
  return withDefaultGrammar(
    resolvePlugins([defaults(), definePlugin("test", () => contents)()]),
  );
}

/**
 * The config of `defaults()` and the fixtures' custom bead types, parsed with
 * `defaultGrammar()`.
 */
export const fixtureConfig: InputConfig = withDefaultGrammar(
  resolvePlugins([defaults(), fixtureBeads()]),
);

/**
 * Overrides that read the fixtures' custom bead
 * types, such as {@link accent} and {@link tuple}, the way the expected
 * announcements in {@link scenarios} and {@link editingScenarios} are
 * written. Give them to an input whose plugins bring those bead types with
 * their own readings, so that its announcements match the scenarios.
 */
export const fixtureOverrides: UntypedOverrides = Object.fromEntries(
  customBeads.map(({ name, read }) => [name, { read }]),
);
