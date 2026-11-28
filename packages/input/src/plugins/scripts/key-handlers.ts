import { bead, subsup, strandAt } from "@math-libraries/strands";
import { caretAt } from "../../edit.js";
import { defineKeyHandler } from "../../key-handler.js";
import { editingSection } from "../../shortcuts.js";
import { rangeOf } from "../../range.js";

/**
 * A key handler that puts the caret in a script of a subsup: `"sup"` for `^`
 * or `"sub"` for `_`.
 *
 * - With a subsup just before the caret (or else just after it), it moves into
 *   that subsup's script, adding the script if it's missing, so `x_1^2` is one
 *   subsup.
 * - With a selection, the selection stays as the base and a new subsup
 *   follows it.
 * - Otherwise it makes a new subsup at the caret, nesting it when the caret is
 *   already in a script.
 */
function scriptKey(key: string, script: "sup" | "sub") {
  return defineKeyHandler({
    help: {
      name: script === "sup" ? "Superscript" : "Subscript",
      section: editingSection,
    },
    keys: key,
    handle(_press, tx) {
      const range = rangeOf(tx.state.root, tx.state.selection, tx.config);
      const { path } = range;
      let gap: number;
      if (range.kind === "slots") {
        gap = range.bead + 1;
      } else {
        gap = range.end;
        if (range.start === range.end) {
          const strand = strandAt(tx.state.root, path);
          for (const index of [gap - 1, gap]) {
            if (strand[index]?.type !== subsup.name) continue;
            tx.addOptionalSlot([...path, { bead: index, slot: script }]);
            return;
          }
        }
      }
      // The selection stays as the base, and the new subsup follows it.
      tx.select(caretAt({ path, gap }));
      tx.insert([bead(subsup, {}, { [script]: [] })]);
      tx.select(
        caretAt({ path: [...path, { bead: gap, slot: script }], gap: 0 }),
      );
    },
  });
}

/**
 * AI-GENERATED DESCRIPTION: The key handler for `^`, which puts the caret in
 * a superscript.
 *
 * With scripts just before the caret, or failing that just after it, it moves
 * into their superscript, adding it if they only had a subscript. With a
 * range selected, the range stays as the base and new scripts go after it.
 * Otherwise it makes new scripts at the caret, nested if the caret is already
 * in a script. The help screen lists it as "Superscript".
 */
export const superscript = scriptKey("^", "sup");
/**
 * AI-GENERATED DESCRIPTION: The key handler for `_`, which puts the caret in
 * a subscript. It works as {@link superscript} does, with the subscript in
 * place of the superscript.
 */
export const subscript = scriptKey("_", "sub");

/**
 * AI-GENERATED DESCRIPTION: {@link superscript} and {@link subscript}, in that
 * order.
 */
export const scriptKeyHandlers = [superscript, subscript];
