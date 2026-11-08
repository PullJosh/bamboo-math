import { defineKeyHandler } from "../../key-handler.js";

/**
 * Mod+A selects the whole root strand. It's a move: not an undo step of its
 * own, though it ends a run of typing.
 */
export const selectAll = defineKeyHandler({
  keys: "Mod+a",
  handle: (_press, tx) =>
    tx.select({
      anchor: { path: [], gap: 0 },
      head: { path: [], gap: tx.state.root.length },
    }),
});
