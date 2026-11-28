import type { Strand } from "@math-libraries/strands";
import { stack } from "./drawing.js";
import { readSlot, type Speech } from "./reading.js";
import { h, renderSlot, type ElementDescription } from "./renderer.js";

// Building blocks for bead types drawn as a sign with optional limits above
// and below, `upper` and `lower`, such as the built-in sums and limits. They
// use only the public drawing and reading helpers, so a plugin author's own
// big operator can be made from them or the same way.

/**
 * AI-GENERATED DESCRIPTION: Spoken names for a bead type's `upper` and `lower`
 * slots, "upper limit" and "lower limit", ready to use as its bead reader's
 * `slots`.
 */
export const limitSlots = {
  upper: { name: "upper limit", short: "upper" },
  lower: { name: "lower limit", short: "lower" },
};

// The `data-char` attribute lets a font stylesheet draw the font's own
// display-size sign (ADR 0033).
/**
 * AI-GENERATED DESCRIPTION: Draws a big operator such as a sum: the upper
 * limit, the sign and the lower limit stacked, with the sign on the baseline.
 *
 * The whole gets the class `className`, and the parts get it with `-upper`,
 * `-sign` and `-lower` added. The sign's element carries its text in
 * `data-char`, so a font stylesheet can replace it with the font's
 * display-size sign.
 *
 * @param className - The class of the whole drawing, such as `math-sum`.
 * @param sign - The text of the sign, such as `∑`.
 * @param drop - How far to lower the whole below the baseline, such as
 *   `0.35em`. The custom property `--<className>-drop` overrides it. Left out,
 *   the drawing isn't lowered.
 */
export function bigOperator(
  className: string,
  sign: string,
  drop?: string,
): ElementDescription<{ slot: "upper" } | { slot: "lower" }> {
  return stack(
    [
      renderSlot("upper", { size: "script", class: `${className}-upper` }),
      h("span", { class: `${className}-sign`, "data-char": sign }, sign),
      renderSlot("lower", { size: "script", class: `${className}-lower` }),
    ],
    {
      baseline: { index: 1, at: "baseline" },
      raise: drop && `calc(-1 * var(--${className}-drop, ${drop}))`,
      class: className,
    },
  );
}

/**
 * AI-GENERATED DESCRIPTION: Reads a sign with optional limits below and above
 * the way MathSpeak reads stacked scripts.
 *
 * The lower limit is read before the upper one. A bead with neither limit is
 * read as the sign alone.
 *
 * @example
 * ```ts
 * import { underOver } from "@math-libraries/input";
 *
 * underOver("sigma summation", { slots: { upper: null, lower: [] } });
 * // → ["sigma summation", "Underscript", readSlot("lower"), "Endscripts"]
 * ```
 */
export function underOver(
  sign: string,
  bead: { slots: { upper: Strand | null; lower: Strand | null } },
): Speech<{ slot: "upper" } | { slot: "lower" }> {
  const { upper, lower } = bead.slots;
  if (upper === null && lower === null) return [sign];
  return [
    sign,
    ...(lower === null ? [] : ["Underscript", readSlot("lower")]),
    ...(upper === null ? [] : ["Overscript", readSlot("upper")]),
    "Endscripts",
  ];
}
