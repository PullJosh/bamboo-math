import { bead, integral } from "@math-libraries/strands";
import { limitSlots } from "../../big-operator.js";
import { defineBead } from "../../define-bead.js";
import { beside, stack } from "../../drawing.js";
import { definePlugin } from "../../plugin.js";
import { readSlot } from "../../reading.js";
import { h, renderSlot } from "../../renderer.js";
import { structuresSection } from "../../shortcuts.js";
import { defineShorthand, type Shorthand } from "../../shorthand.js";

// The `integrals` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `integrals.css`, beside it.

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: structuresSection });

/**
 * Draws a narrowed integral sign, lowered, with its limits beside it, as
 * MathQuill does. The limits hang on an empty line on the baseline: the
 * upper raised in it, by the sign's top, and the lower below it, tucked
 * under the sign. Neither limit moves the other, unless the upper reaches
 * below the line.
 *
 * Reads an integral with its limits as scripts, as screen reader users hear
 * them elsewhere (#74): "integral Subscript 0 Superscript 1 Baseline x", the
 * lower limit first.
 */
export const integralBead = defineBead({
  ...integral,
  render: ({ slots }) => {
    const { upper, lower } = slots;
    // Named by its character, as a big operator's sign is, so a font
    // stylesheet can draw the font's display-size integral (ADR 0033).
    const sign = h(
      "span",
      { class: "math-integral-glyph", "data-char": "∫" },
      "∫",
    );
    const lowered = stack([sign], {
      baseline: { index: 0, at: "baseline" },
      raise: "calc(-1 * var(--math-integral-drop, 0.32em))",
      align: "start",
      class: "math-integral-sign",
    });
    if (!upper && !lower) return beside([lowered], { class: "math-integral" });
    const line = h(
      "span",
      { class: "math-integral-line" },
      "\u200b",
      ...(upper
        ? [
            renderSlot("upper", {
              size: "script",
              class: "math-integral-upper",
            }),
          ]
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
    return beside([lowered, limits], { class: "math-integral" });
  },
  read: {
    name: "integral",
    slots: limitSlots,
    speech: () => [
      "integral",
      readSlot("lower", { level: "subscript" }),
      readSlot("upper", { level: "superscript" }),
    ],
  },
});

/**
 * AI-GENERATED DESCRIPTION: The shorthand that turns `int` into an integral
 * sign with no limits, listed on the help screen as "Integral".
 */
export const integralShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "int",
    help: structure("Integral"),
    replace: [bead(integral)],
  }),
];

/**
 * AI-GENERATED DESCRIPTION: The plugin that brings the integral bead type and
 * the `int` shorthand that makes one.
 *
 * An integral is drawn with its limits beside the sign, and read with them as
 * scripts: "integral Subscript 0 Superscript 1 Baseline x". The default
 * grammar doesn't parse integrals yet, so they have no meaning in the parsed
 * contents. Its styles are in `@math-libraries/input/dom/integrals.css`.
 */
export const integrals = definePlugin("integrals", () => ({
  beads: [integralBead],
  shorthands: integralShorthands,
}));
