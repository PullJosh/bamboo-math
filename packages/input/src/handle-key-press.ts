import { checkConfig, type InputConfig, type InputContext } from "./config.js";
import { matchesKeys, type KeyPress } from "./key-press.js";
import type { InputState } from "./state.js";
import {
  runTransaction,
  type Transaction,
  type TransactionResult,
} from "./transaction.js";

/**
 * AI-GENERATED DESCRIPTION: What {@link handleKeyPress} returns for a key
 * press a key handler took. It's the same {@link TransactionResult} as any
 * other transaction's.
 */
export type HandledKeyPress = TransactionResult;

// ADR 0019.
/**
 * AI-GENERATED DESCRIPTION: Runs a key press through the config's key
 * handlers and returns the result of the first one that takes an action.
 *
 * Each key handler whose keys match is tried in priority order, with its own
 * {@link Transaction}. Returns `undefined` when every key handler ignores the
 * press, which tells DOM code to let the browser handle the key. If an
 * `insert` asked for shorthands and one was completed at the caret, it's
 * replaced after the transaction ends, as a separate undo step.
 *
 * Nothing changes the state itself: the caller applies the result.
 *
 * @throws If a key handler, action or shorthand throws, for example when an
 *   edit leaves a bead whose bead type isn't in the config. Nothing is
 *   applied. Also throws if the config is invalid, though a config from
 *   {@link resolvePlugins} has already been checked.
 */
export function handleKeyPress(
  state: InputState,
  press: KeyPress,
  config: InputConfig,
  context: InputContext,
): HandledKeyPress | undefined {
  checkConfig(config);
  const mac = context.platform === "mac";
  for (const handler of config.keyHandlers) {
    if (handler.keys && !handler.keys.some((k) => matchesKeys(press, k, mac))) {
      continue;
    }
    const handled = runTransaction(state, config, context, press, (tx) =>
      handler.handle(press, tx),
    );
    if (handled) return handled;
  }
  return undefined;
}

/**
 * AI-GENERATED DESCRIPTION: Runs `body` in a transaction on `state`, as if the
 * user had made the edits, without a key press. This is what `input.act`
 * calls.
 *
 * The edits become undo steps and shorthands apply, as they would for a key
 * press. Returns `undefined` if `body` takes no action.
 *
 * @throws If `body`, an action or a shorthand throws, including the
 *   clipboard action, which only works during a copy or cut. Nothing is
 *   applied.
 */
export function act(
  state: InputState,
  config: InputConfig,
  context: InputContext,
  body: (tx: Transaction) => void,
): TransactionResult | undefined {
  checkConfig(config);
  return runTransaction(state, config, context, undefined, body);
}
