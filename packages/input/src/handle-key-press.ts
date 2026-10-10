import type { ClipboardContent } from "./clipboard.js";
import { checkConfig, isMac, type InputConfig } from "./config.js";
import { editHelpers } from "./edit-helpers.js";
import { record } from "./history.js";
import type { EditResult, KeyHandlerContext } from "./key-handler.js";
import { matchesKeys, type KeyPress } from "./key-press.js";
import { checkKnownBeadTypes } from "./known-bead-types.js";
import { applyShorthands, insertedBeforeCaret } from "./shorthand.js";
import type { InputState } from "./state.js";

/**
 * A key press a key handler took: the state after it, and any content for the
 * clipboard.
 */
export interface HandledKeyPress {
  state: InputState;
  /** Content for whatever owns the DOM to put on the clipboard. */
  clipboard?: ClipboardContent;
}

/**
 * Handles a key press: calls the config's key handlers in order, and returns
 * the state from the first that doesn't ignore the press, with the edit
 * recorded in its undo history, and any content the edit puts on the
 * clipboard. Returns `undefined` if every key handler ignores the press, so
 * that DOM code knows whether to call `preventDefault`. When the edit's
 * shorthand setting is on and it inserted a bead just before the caret, the
 * shorthand it completes, if any, is then replaced, as an undo step of its
 * own. Throws if the config is invalid (see `defineInputConfig`, which checks
 * a config as it's built). Also throws if an edit or shorthand leaves a bead
 * whose bead type isn't in the config.
 */
export function handleKeyPress(
  state: InputState,
  press: KeyPress,
  config: InputConfig,
): HandledKeyPress | undefined {
  checkConfig(config);
  const mac = isMac(config);
  const ctx: KeyHandlerContext = { config, edit: editHelpers };
  for (const handler of config.keyHandlers) {
    if (handler.keys && !handler.keys.some((k) => matchesKeys(press, k, mac))) {
      continue;
    }
    const result = handler.handle(press, state, ctx);
    if (result === undefined) continue;
    const edit: EditResult = "state" in result ? result : { state: result };
    const after = edit.state;
    if (after.root !== state.root) {
      checkKnownBeadTypes(after.root, config.beadTypes);
    }
    const undo = edit.undo ?? handler.undo;
    const edited = { ...after, history: record(state, after, undo) };
    const shorthands = edit.shorthands ?? handler.shorthands ?? undo !== "none";
    const next =
      shorthands && insertedBeforeCaret(state.root, edited)
        ? replaceShorthand(edited, config)
        : edited;
    return edit.clipboard
      ? { state: next, clipboard: edit.clipboard }
      : { state: next };
  }
  return undefined;
}

/**
 * The state with the shorthand that fires at the caret replaced, as an undo
 * step of its own after the edit that completed it, so that undoing it brings
 * back what the user typed. The state as it was if none fires.
 */
function replaceShorthand(state: InputState, config: InputConfig): InputState {
  const fired = applyShorthands(state, config.shorthands);
  if (!fired) return state;
  const after = fired.state;
  checkKnownBeadTypes(after.root, config.beadTypes);
  return { ...after, history: record(state, after, "own-step") };
}
