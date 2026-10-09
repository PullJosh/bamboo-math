import { checkCreatedBeads } from "./created-beads.js";
import { checkConfig, isMac, type InputConfig } from "./config.js";
import type { KeyHandlerContext } from "./key-handler.js";
import { matchesKeys, type KeyPress } from "./key-press.js";
import type { InputState } from "./state.js";

/**
 * Handles a key press: calls the config's key handlers in order, and returns
 * the state from the first that doesn't ignore the press, or `undefined` if
 * every one ignores it, so that DOM code knows whether to call
 * `preventDefault`. Throws if the config is invalid: two bead types share a
 * name, or a key handler declares a bead type that isn't in the config.
 * Also throws if the edit creates a bead of a bead type that its key handler
 * didn't declare.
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
    checkCreatedBeads(state.root, result.root, handler);
    return result;
  }
  return undefined;
}
