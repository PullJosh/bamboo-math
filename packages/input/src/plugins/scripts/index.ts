import { subsup, type Strand } from "@math-libraries/strands";
import { defineBead } from "../../define-bead.js";
import { stack } from "../../drawing.js";
import { scriptKeyHandlers } from "./key-handlers.js";
import { definePlugin } from "../../plugin.js";
import { readSlot } from "../../reading.js";
import { h, renderSlot } from "../../renderer.js";

// The `scripts` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `scripts.css`, beside it.

/** The digits a strand holds, or `undefined` if it holds anything else. */
function digitsIn(strand: Strand): string | undefined {
  let digits = "";
  for (const bead of strand) {
    const value = bead.type === "char" ? bead.properties.value : undefined;
    if (typeof value !== "string" || !/^\d$/.test(value)) return undefined;
    digits += value;
  }
  return digits === "" ? undefined : digits;
}

/** The words for an exponent of just 2 or 3: "squared", "cubed". */
function powerWord(strand: Strand | null): string | undefined {
  if (strand === null) return undefined;
  const digits = digitsIn(strand);
  if (digits === "2") return "squared";
  if (digits === "3") return "cubed";
  return undefined;
}

/**
 * Draws a superscript over a subscript, on the subscript's baseline,
 * lowered. A lone superscript is anchored by its bottom and a lone subscript
 * by its top, as TeX does, so tall scripts clear the base. The offsets are
 * fixed: a subsup can't see the bead before it, so it can't clear a tall
 * base.
 *
 * Reads scripts at their script levels, the subscript first: "x Superscript
 * n", "cap T Subscript n Superscript 2"; the engine says "Baseline" and the
 * nested level words. A superscript of just 2 or 3, with no subscript, is
 * "squared" or "cubed".
 */
export const subsupBead = defineBead({
  ...subsup,
  render: (bead) => {
    const { sup, sub } = bead.slots;
    const options = { align: "start", class: "math-subsup" } as const;
    if (sup && sub) {
      return stack(
        [
          renderSlot("sup", { size: "script", class: "math-subsup-sup" }),
          renderSlot("sub", { size: "script", class: "math-subsup-sub" }),
        ],
        {
          ...options,
          baseline: { index: 1, at: "baseline" },
          raise: "calc(-1 * var(--math-subsup-drop, 0.55ex))",
        },
      );
    }
    if (sub) {
      return stack(
        [renderSlot("sub", { size: "script", class: "math-subsup-sub" })],
        {
          ...options,
          baseline: { index: 0, at: "above" },
          raise: "var(--math-subscript-raise, 0.8ex)",
        },
      );
    }
    // With neither script, there's nothing to draw.
    if (!sup) return h("span", { class: "math-subsup" });
    return stack(
      [renderSlot("sup", { size: "script", class: "math-subsup-sup" })],
      {
        ...options,
        baseline: { index: 0, at: "below" },
        raise: "var(--math-superscript-raise, 0.5ex)",
      },
    );
  },
  read: {
    name: "script",
    slots: {
      sup: { name: "superscript", short: "sup" },
      sub: { name: "subscript", short: "sub" },
    },
    speech: (bead) => {
      const power = bead.slots.sub === null && powerWord(bead.slots.sup);
      if (power) return [power];
      return [
        readSlot("sub", { level: "subscript" }),
        readSlot("sup", { level: "superscript" }),
      ];
    },
  },
});

/**
 * AI-GENERATED DESCRIPTION: The plugin that brings the bead type for
 * superscripts and subscripts, and {@link scriptKeyHandlers}, the `^` and `_`
 * keys that make them.
 *
 * One bead holds both scripts, so `x_1^2` is a single bead after `x`. Scripts
 * are read with their script level, subscript first: "cap T Subscript n
 * Superscript 2". A superscript of just 2 or 3, with no subscript, is read
 * "squared" or "cubed". Its styles are in
 * `@math-libraries/input/dom/scripts.css`.
 */
export const scripts = definePlugin("scripts", () => ({
  beads: [subsupBead],
  keyHandlers: scriptKeyHandlers,
}));
