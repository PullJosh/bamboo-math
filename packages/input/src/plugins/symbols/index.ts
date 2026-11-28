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

/**
 * AI-GENERATED DESCRIPTION: The shorthands that turn `inf`, `<=`, `>=`, `!=`
 * and `->` into ∞, ≤, ≥, ≠ and →.
 *
 * Each is listed on the help screen under "Symbols". `−>`, with the minus
 * sign that `-` types by default, makes → too.
 */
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

/**
 * AI-GENERATED DESCRIPTION: The plugin that brings
 * {@link symbolShorthands}: `inf` for ∞, `<=` for ≤, and so on.
 *
 * It only changes what's typed. What ∞ or ≤ means comes from the grammar. It
 * needs the `typing` plugin.
 */
export const symbols = definePlugin("symbols", () => ({
  shorthands: symbolShorthands,
  requires: ["typing"],
}));
