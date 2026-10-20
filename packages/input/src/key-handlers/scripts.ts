import { bead } from "../bead-type.js";
import { subsup } from "../bead-types.js";
import { caretAt } from "../edit.js";
import { defineKeyHandler } from "../key-handler.js";
import { editingSection } from "../shortcuts.js";
import { strandAt } from "../position.js";
import { rangeOf } from "../range.js";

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

export const superscript = scriptKey("^", "sup");
export const subscript = scriptKey("_", "sub");

/** `^` for a superscript and `_` for a subscript. */
export const scriptKeyHandlers = [superscript, subscript];
