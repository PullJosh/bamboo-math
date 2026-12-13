import { strandAt, type Strand } from "@math-libraries/strands";
import { stack } from "./drawing.js";
import { defineKeyHandler, type KeyHandler } from "./key-handler.js";
import { readSlot, type Speech } from "./reading.js";
import { h, renderSlot, type ElementDescription } from "./renderer.js";

// Building blocks for bead types drawn as a sign with optional limits above
// and below, `upper` and `lower`, such as the built-in sums and limits. They
// use only the public drawing and reading helpers, so a plugin author's own
// big operator can be made from them or the same way.

/**
 * Spoken names for a bead type's `upper` and `lower`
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
 * Draws a big operator such as a sum: the upper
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
 * Reads a sign with optional limits below and above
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

/**
 * Key handlers for Backspace and Delete in an empty
 * limit of a big operator of the bead type named `type`: they remove just
 * that limit and keep the sign, so `∫` with an empty lower limit becomes
 * `∫`, and `∑` with both limits empty loses one at a time. Anywhere else
 * they take no action, and the `editing` plugin's Backspace and Delete,
 * which would delete a bead whose slots are all empty, act as usual.
 *
 * Each call makes new handlers, since a plugin's key handlers are listed
 * once.
 */
export function emptyLimitKeyHandlers(type: string): KeyHandler[] {
  return (["Backspace", "Delete"] as const).map((key) =>
    defineKeyHandler({
      keys: key,
      handle(_press, tx) {
        const { range } = tx;
        if (range.kind === "slots" || range.start !== range.end) return;
        const last = range.path.at(-1);
        if (!last || !("slot" in last)) return;
        if (last.slot !== "upper" && last.slot !== "lower") return;
        if (strandAt(tx.state.root, range.path).length > 0) return;
        const outer = strandAt(tx.state.root, range.path.slice(0, -1));
        if (outer[last.bead]?.type !== type) return;
        tx.removeOptionalSlot(
          range.path,
          key === "Delete" ? "forward" : "backward",
        );
      },
    }),
  );
}
