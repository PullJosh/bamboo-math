import { checkConfig, type InputConfig, type InputContext } from "./config.js";
import { matchesKeys, type KeyPress } from "./key-press.js";
import type { InputState } from "./state.js";
import {
  runTransaction,
  type Transaction,
  type TransactionResult,
} from "./transaction.js";

/**
 * What {@link handleKeyPress} returns for a key
 * press a key handler took. It's the same {@link TransactionResult} as any
 * other transaction's.
 */
export type HandledKeyPress = TransactionResult;

// ADR 0019.
/**
 * Works out what pressing a key would do in a math input, without needing an
 * input on a page. Use it to test a plugin, or to run Bamboo's editing
 * somewhere other than its own inputs.
 *
 * You don't need it to press a key in an actual input: use {@link Input.press}.
 *
 * It looks through the key handlers in `config` for the first one that acts on
 * the key, and returns what that did. Nothing else changes, so to press several
 * keys, pass each result's `state` to the next call. If the key completes a
 * shorthand, such as the last letter of `sqrt`, the result has the replacement
 * too, as an undo step of its own.
 *
 * @param state - The math and selection before the key press. Make one with
 *   {@link createState}.
 * @param press - The key and any modifiers held with it, such as
 *   `{ key: "/" }`.
 * @param config - The input's features and grammar. Make one with
 *   {@link resolvePlugins}, as in the example, or use {@link Input.config}.
 * @param context - What else affects editing: the user's device, and their
 *   preferences. `{ platform: "other" }` is enough for most uses.
 * @returns What the key did, with the new `state`, or `undefined` if no key
 *   handler acted on it. In a browser, that means the browser should handle the
 *   key itself.
 * @throws If a key handler or shorthand throws, or leaves math that isn't
 *   valid, such as a structure that none of the plugins has. Also if `config`
 *   isn't valid, though one from {@link resolvePlugins} has already been
 *   checked.
 *
 * @example
 * ```ts
 * import {
 *   createState,
 *   defaults,
 *   handleKeyPress,
 *   resolvePlugins,
 * } from "@bamboo-math/input";
 * import { defaultGrammar, resolveGrammar } from "@bamboo-math/strands";
 *
 * const config = {
 *   ...resolvePlugins([defaults()]),
 *   grammar: resolveGrammar([defaultGrammar()]),
 * };
 *
 * let state = createState([]);
 * for (const key of ["1", "/", "2"]) {
 *   const result = handleKeyPress(state, { key }, config, { platform: "other" });
 *   if (result) state = result.state;
 * }
 * // `state.root` is now one fraction, with 1 over 2.
 * ```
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
 * Runs an edit on the math from a math input, without needing an input on a
 * page. Use it to test a plugin's edits, or to change saved math on a server.
 *
 * You don't need it to edit an actual input: use {@link Input.act}, which does
 * the same thing to that input.
 *
 * @param state - The math and selection to start from. Make one with
 *   {@link createState}. It isn't changed.
 * @param config - The input's features and grammar. Make one with
 *   {@link resolvePlugins}, or use {@link Input.config}.
 * @param context - What else affects editing: the user's device, and their
 *   preferences. `{ platform: "other" }` is enough for most uses.
 * @param body - Makes the edit, by calling methods of the {@link Transaction}
 *   it's given, such as `tx.insert`. Everything it does is one undo step.
 * @returns What the edit did, with the new `state`, or `undefined` if `body`
 *   did nothing.
 * @throws If `body` or a shorthand throws, or leaves math that isn't valid,
 *   such as a structure that none of the plugins has. `tx.setClipboard` always
 *   throws here, because there's no clipboard to write to.
 *
 * @example
 * ```ts
 * import { act, createState, defaults, resolvePlugins } from "@bamboo-math/input";
 * import { chars } from "@bamboo-math/strands";
 *
 * const config = resolvePlugins([defaults()]);
 *
 * const result = act(
 *   createState(chars("x")),
 *   config,
 *   { platform: "other" },
 *   (tx) => {
 *     tx.move("End");
 *     tx.insert(chars("+1"));
 *   },
 * );
 * console.log(result?.state.root); // the math x+1
 * ```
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
