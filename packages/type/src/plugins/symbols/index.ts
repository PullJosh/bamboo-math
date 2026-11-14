import { infinityParselet } from "@math-libraries/strands";
import { defineShorthand, type Shorthand } from "../../shorthand.js";
import { definePlugin } from "../../plugin.js";

// The `symbols` plugin (ADR 0029), made with the same public exports plugin
// authors use.

/**
 * A shorthand that types `value` in place of the characters `text`, listed
 * in the help screen under `value` in `section`.
 */
function symbol(text: string, value: string, section: string): Shorthand {
  return defineShorthand({
    match: text,
    replace: value,
    help: { name: value, section },
  });
}

/** Shorthands for symbols: ∞, ≤, ≥, ≠ and →. */
export const symbolShorthands: readonly Shorthand[] = [
  symbol("inf", "∞", "Symbols"),
  symbol("<=", "≤", "Symbols"),
  symbol(">=", "≥", "Symbols"),
  symbol("!=", "≠", "Symbols"),
  symbol("->", "→", "Symbols"),
  // `-` types a minus sign by default (`defaultKeyMap`), so `−>` makes an
  // arrow too. It's left out of help, which lists `->`, the keys pressed.
  defineShorthand({ match: "−>", replace: "→" }),
];

/** Symbols: `inf` for ∞, `<=` for ≤ and so on, and parsing ∞. */
export const symbols = definePlugin("symbols", () => ({
  shorthands: symbolShorthands,
  parselets: [infinityParselet],
  requires: ["typing"],
}));
