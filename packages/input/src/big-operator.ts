import type { Strand } from "@math-libraries/strands";
import { stack } from "./drawing.js";
import { readSlot, type Speech } from "./reading.js";
import { h, renderSlot, type ElementDescription } from "./renderer.js";

// Building blocks for bead types drawn as a sign with optional limits above
// and below, `upper` and `lower`, such as the built-in sums and limits. They
// use only the public drawing and reading helpers, so a plugin author's own
// big operator can be made from them or the same way.

/**
 * The slot names of a bead type with an `upper` and a `lower` limit, for its
 * bead reader's `slots`: "upper limit" and "lower limit".
 */
export const limitSlots = {
  upper: { name: "upper limit", short: "upper" },
  lower: { name: "lower limit", short: "lower" },
};

/**
 * Draws a big operator: its upper limit, its sign and its lower limit,
 * stacked, on the sign's baseline. `className` is the class of the whole,
 * such as `math-sum`; the parts get it with `-upper`, `-sign` and `-lower`.
 * The sign is named by its text in `data-char`, so a font stylesheet can
 * draw the font's display-size sign over it (ADR 0033).
 * Given `drop`, the whole is lowered by the custom property
 * `--<className>-drop`, falling back to `drop`, such as `0.35em`.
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
 * Speech for a sign with limits below and above, read as MathSpeak reads
 * stacked scripts: "sigma summation Underscript n equals 1 Overscript 10
 * Endscripts"; just the sign with neither.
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
