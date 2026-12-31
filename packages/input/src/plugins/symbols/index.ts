import { bead, char, strandAt } from "@bamboo-math/strands";
import { defineKeyHandler } from "../../key-handler.js";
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
 * The shorthands that turn `inf`, `<=`, `>=`, `!=`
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
 * What each symbol drawn with an extra stroke goes back to on Backspace: the
 * bar of "or equal to" or the slash of "not" comes off, and an arrow loses
 * its head, leaving the minus sign `-` types by default.
 */
const strokeRemovals: Readonly<Record<string, string>> = {
  "≤": "<",
  "≥": ">",
  "≠": "=",
  "≢": "≡",
  "∉": "∈",
  "⊆": "⊂",
  "⊇": "⊃",
  "⊄": "⊂",
  "→": "−",
};

/**
 * The key handler that makes Backspace, with a
 * caret just after a symbol drawn with an extra stroke, take the stroke off
 * rather than delete the symbol: ≤ becomes <, ≥ becomes >, ≠ becomes =,
 * → becomes − (a minus sign), and likewise ≢, ∉, ⊆, ⊇ and ⊄ become ≡, ∈, ⊂,
 * ⊃ and ⊂.
 *
 * It's as if undoing the `<=`, `>=`, `!=` or `->` shorthand, however the
 * symbol was typed. A second Backspace deletes what's left. Anywhere else it
 * takes no action, and Backspace does what it always does. Filter it out of
 * the input's key handlers to have Backspace delete these symbols whole.
 */
export const backspaceRemovesStroke = defineKeyHandler({
  keys: "Backspace",
  handle: (_press, tx) => {
    const { range } = tx;
    if (range.kind !== "strand" || range.start !== range.end) return;
    const { path, start: gap } = range;
    const before = strandAt(tx.state.root, path)[gap - 1];
    if (before?.type !== "char") return;
    const simpler = strokeRemovals[before.properties.value as string];
    if (!simpler) return;
    tx.replaceRange({ path, start: gap - 1, end: gap }, [
      bead(char, { value: simpler }),
    ]);
    // Replacing a bead has no default announcement, so say where the caret
    // is now, which names the symbol left before it.
    if (tx.reading) tx.announce(tx.readAloud("position"));
  },
});

/**
 * Lets people type common math symbols, such as ≤ and →, with ordinary keys.
 *
 * | Typed | Becomes |
 * | ----- | ------- |
 * | `<=`  | ≤       |
 * | `>=`  | ≥       |
 * | `!=`  | ≠       |
 * | `->`  | →       |
 * | `inf` | ∞       |
 *
 * Backspace just after one of the first four takes it apart instead of deleting
 * it, so ≤ goes back to <, and → to −. Pressing Backspace again deletes what's
 * left. This also works for ≢, ∉, ⊆, ⊇ and ⊄, which become ≡, ∈, ⊂, ⊃ and ⊂.
 *
 * `defaults()` includes this plugin. In your own list of plugins, it needs
 * {@link typing} beside it.
 *
 * The plugin only puts the symbols in the input. What they mean when the math
 * is parsed is up to the input's grammar.
 */
export const symbols = definePlugin("symbols", () => ({
  shorthands: symbolShorthands,
  keyHandlers: [backspaceRemovesStroke],
  requires: ["typing"],
}));
