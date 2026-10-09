import { addOptionalSlot } from "../add-optional-slot.js";
import { bead } from "../bead-type.js";
import { subsup } from "../bead-types.js";
import { updateStrand } from "../edit.js";
import { defineKeyHandler } from "../key-handler.js";
import { strandAt } from "../position.js";
import { rangeOf } from "../range.js";

/**
 * A key handler that puts the caret in a script of a subsup: `"sup"` for `^`
 * or `"sub"` for `_`. Named `"scripts:<key>"`.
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
    name: `scripts:${key}`,
    keys: key,
    beadTypes: [subsup],
    handle(_press, state, { config }) {
      const range = rangeOf(state.root, state.selection, config);
      let path = range.path;
      let gap: number;
      if (range.kind === "slots") {
        gap = range.bead + 1;
      } else {
        gap = range.end;
        if (range.start === range.end) {
          const strand = strandAt(state.root, path);
          for (const index of [gap - 1, gap]) {
            if (strand[index]?.type !== subsup.name) continue;
            return addOptionalSlot(
              state,
              [...path, { bead: index, slot: script }],
              config,
            );
          }
        }
      }
      const root = updateStrand(state.root, path, (strand) => [
        ...strand.slice(0, gap),
        bead(subsup, {}, { [script]: [] }),
        ...strand.slice(gap),
      ]);
      const position = { path: [...path, { bead: gap, slot: script }], gap: 0 };
      return {
        ...state,
        root,
        selection: {
          anchor: position,
          head: { ...position, path: [...position.path] },
        },
      };
    },
  });
}

/** `^` for a superscript and `_` for a subscript. */
export const scriptKeyHandlers = [scriptKey("^", "sup"), scriptKey("_", "sub")];
