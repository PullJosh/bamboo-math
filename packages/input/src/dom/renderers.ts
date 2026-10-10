import { char, fraction } from "../bead-types.js";
import { defineRenderer, h, slot } from "./renderer.js";

// The built-in bead renderers, defined with the same public `defineRenderer`
// bead type authors use.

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

/** Every built-in bead renderer, keyed by bead type name. */
export const defaultRenderers = {
  char: charRenderer,
  fraction: fractionRenderer,
} as const;
