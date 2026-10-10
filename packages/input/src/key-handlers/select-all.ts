import { defineKeyHandler } from "../key-handler.js";

/**
 * Mod+A selects the whole root strand. It's a move: not an undo step of its
 * own, though it ends a run of typing.
 */
export const selectAll = defineKeyHandler({
  keys: "Mod+a",
  undo: "none",
  handle: (_press, state) => ({
    ...state,
    selection: {
      anchor: { path: [], gap: 0 },
      head: { path: [], gap: state.root.length },
    },
  }),
});
