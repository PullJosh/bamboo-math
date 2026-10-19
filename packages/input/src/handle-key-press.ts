import { checkConfig, isMac, type InputConfig } from "./config.js";
import { matchesKeys, type KeyPress } from "./key-press.js";
import type { InputState } from "./state.js";
import {
  runTransaction,
  type Transaction,
  type TransactionResult,
} from "./transaction.js";

/**
 * A key press a key handler took: the state after it, with its edit recorded
 * in the undo history, what to announce, and any content for the clipboard.
 * Plain data, for whatever owns the DOM to apply.
 */
export type HandledKeyPress = TransactionResult;

/**
 * Handles a key press: calls the config's key handlers in order, each with a
 * transaction (ADR 0019), and returns what the first that takes an action
 * did. Returns `undefined` if every key handler ignores the press, so that
 * DOM code knows whether to call `preventDefault`. When an insert asked for
 * shorthands, the shorthand completed at the caret, if any, is replaced once
 * the transaction ends, as an undo step of its own.
 *
 * Throws, and nothing is applied, if a key handler, an action or a shorthand
 * throws, as when an edit leaves a bead whose bead type isn't in the config.
 * Also throws if the config is invalid (see `defineInputConfig`, which checks
 * a config as it's built).
 */
export function handleKeyPress(
  state: InputState,
  press: KeyPress,
  config: InputConfig,
): HandledKeyPress | undefined {
  checkConfig(config);
  const mac = isMac(config);
  for (const handler of config.keyHandlers) {
    if (handler.keys && !handler.keys.some((k) => matchesKeys(press, k, mac))) {
      continue;
    }
    const handled = runTransaction(state, config, press, (tx) =>
      handler.handle(press, tx),
    );
    if (handled) return handled;
  }
  return undefined;
}

/**
 * Takes actions on a state as the user would, in a transaction without a key
 * press: what `input.act` runs. Its edits are undo steps and shorthands
 * apply, as for a key press, but it can't put content on the clipboard.
 * Returns what to apply, or `undefined` if `body` took no action. Throws, and
 * nothing is applied, if `body`, an action or a shorthand throws.
 */
export function act(
  state: InputState,
  config: InputConfig,
  body: (tx: Transaction) => void,
): TransactionResult | undefined {
  checkConfig(config);
  return runTransaction(state, config, undefined, body);
}
