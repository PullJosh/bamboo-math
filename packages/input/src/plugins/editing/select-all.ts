import { defineKeyHandler } from "../../key-handler.js";

/**
 * The key handler for Mod+A, which selects the
 * whole root strand.
 *
 * Like any change to the selection alone, it isn't an undo step, though it
 * ends a run of typing.
 */
export const selectAll = defineKeyHandler({
  keys: "Mod+a",
  handle: (_press, tx) =>
    tx.select({
      anchor: { path: [], gap: 0 },
      head: { path: [], gap: tx.state.root.length },
    }),
});
