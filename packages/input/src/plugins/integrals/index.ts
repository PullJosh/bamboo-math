import { bead, integral, strandAt } from "@bamboo-math/strands";
import { emptyLimitKeyHandlers, limitSlots } from "../../big-operator.js";
import { defineBead } from "../../define-bead.js";
import { beside, stack } from "../../drawing.js";
import { defineKeyHandler } from "../../key-handler.js";
import { definePlugin } from "../../plugin.js";
import { readSlot } from "../../reading.js";
import { h, renderSlot } from "../../renderer.js";
import { defineShorthand, type Shorthand } from "../../shorthand.js";

// The `integrals` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `integrals.css`, beside it.

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: "Structures" });

/**
 * Draws an integral sign on the math axis with its limits beside it. The limits hang on an empty line on the baseline: the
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
  role: "operator",
  render: ({ slots }) => {
    const { upper, lower } = slots;
    // Named by its character, as a big operator's sign is, so a font
    // stylesheet can draw the font's display-size integral (ADR 0033).
    const sign = h(
      "span",
      { class: "bamboo-integral-glyph", "data-char": "∫" },
      "∫",
    );
    const lowered = stack([sign], {
      baseline: { index: 0, at: "baseline" },
      raise: "calc(-1 * var(--bamboo-integral-drop, 0em))",
      align: "start",
      class: "bamboo-integral-sign",
    });
    if (!upper && !lower)
      return beside([lowered], { class: "bamboo-integral" });
    const line = h(
      "span",
      { class: "bamboo-integral-line" },
      "\u200b",
      ...(upper
        ? [
            renderSlot("upper", {
              size: "script",
              class: "bamboo-integral-upper",
            }),
          ]
        : []),
    );
    const limits = stack(
      [
        line,
        renderSlot("lower", { size: "script", class: "bamboo-integral-lower" }),
      ],
      {
        baseline: { index: 0, at: "baseline" },
        align: "start",
        class: "bamboo-integral-limits",
      },
    );
    return beside([lowered, limits], { class: "bamboo-integral" });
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
 * The shorthand that turns `int` into an integral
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
 * A key handler that gives the integral sign just
 * before the caret a limit,
 * as LaTeX writes them: `_` for the lower, `^` for the upper. It adds the
 * limit if it's missing and puts the caret at its end. Anywhere else it
 * takes no action, so the press goes on to the `scripts` plugin's `_` and
 * `^`.
 */
function limitKey(key: string, limit: "upper" | "lower") {
  return defineKeyHandler({
    keys: key,
    handle(_press, tx) {
      const { range } = tx;
      if (range.kind === "slots" || range.start !== range.end) return;
      const index = range.start - 1;
      if (strandAt(tx.state.root, range.path)[index]?.type !== integral.name) {
        return;
      }
      tx.addOptionalSlot([...range.path, { bead: index, slot: limit }]);
    },
  });
}

/**
 * The key handlers for `^` and `_` typed right
 * after an integral sign, which give it an upper or lower limit and put the
 * caret in it, so `∫_0` is typed as LaTeX writes it. Typed anywhere else,
 * they pass the press on, and `^` and `_` make scripts as usual. Then
 * Backspace and Delete in an empty limit, which remove just that limit, so
 * the integral is left indefinite.
 */
export const integralLimitKeyHandlers = [
  limitKey("^", "upper"),
  limitKey("_", "lower"),
  ...emptyLimitKeyHandlers(integral.name),
];

/**
 * Lets people type integrals. Typing `int` makes an integral sign with no
 * limits. Pressing `_` right after the sign adds a lower limit, and `^` adds an
 * upper one, so `int_0` starts an integral from 0.
 *
 * Backspace or Delete in an empty limit removes just that limit. Anywhere else,
 * `_` and `^` make subscripts and superscripts as usual.
 *
 * This plugin is included in `defaults()`. If you're building your own list of
 * plugins, also import its stylesheet, `@bamboo-math/input/dom/integrals.css`.
 *
 * With the default grammar, which includes `integralsGrammar`, the sign and
 * everything up to `dx` are understood as an integral.
 *
 * Screen readers hear the limits as a subscript and a superscript, lower limit
 * first: "integral Subscript 0 Superscript 1 Baseline x".
 */
export const integrals = definePlugin("integrals", () => ({
  beads: [integralBead],
  shorthands: integralShorthands,
  keyHandlers: integralLimitKeyHandlers,
}));
