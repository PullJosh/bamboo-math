import { checkCreatedBeads } from "./created-beads.js";
import { checkConfig, isMac, type InputConfig } from "./config.js";
import { isInHistory, record } from "./history.js";
import type { EditResult, KeyHandlerContext } from "./key-handler.js";
import { matchesKeys, type KeyPress } from "./key-press.js";
import type { InputState } from "./state.js";

/**
 * Handles a key press: calls the config's key handlers in order, and returns
 * the state from the first that doesn't ignore the press, with the edit
 * recorded in its undo history, or `undefined` if every one ignores it, so
 * that DOM code knows whether to call `preventDefault`. Throws if the config
 * is invalid: two bead types share a name, or a key handler declares a bead
 * type that isn't in the config. Also throws if the edit creates a bead of a
 * bead type that its key handler didn't declare.
 */
export function handleKeyPress(
  state: InputState,
  press: KeyPress,
  config: InputConfig,
): InputState | undefined {
  checkConfig(config);
  const mac = isMac(config);
  const ctx: KeyHandlerContext = { config };
  for (const handler of config.keyHandlers) {
    if (handler.keys && !handler.keys.some((k) => matchesKeys(press, k, mac))) {
      continue;
    }
    const result = handler.handle(press, state, ctx);
    if (result === undefined) continue;
    const edit: EditResult = "state" in result ? result : { state: result };
    const after = edit.state;
    // Undo and redo bring back contents the history recorded, which can hold
    // more beads of a type than the contents they replace (undoing a delete,
    // say) without the key handler creating any. Contents that are, by
    // identity, ones in the history were already in the input, so they're
    // exempt. A key handler can only pass this by restoring the history's own
    // contents, so undo and redo stay ordinary key handlers with no special
    // treatment here.
    if (!isInHistory(after.root, state.history)) {
      checkCreatedBeads(state.root, after.root, handler);
    }
    return {
      ...after,
      history: record(state, after, edit.undo ?? handler.undo),
    };
  }
  return undefined;
}
