import { defineKeyHandler, type KeyHandler } from "../key-handler.js";
import { readAll, whereAmI, type ReviewOptions } from "../review.js";
import type { Transaction } from "../transaction.js";

// The review commands (#76): key handlers that change nothing and announce
// part of the input. Alt+Shift+letter, which is Option+Shift+letter on a
// Mac, matched by the physical key, since Option changes `key` (ADR 0009).

/** What a review reading reads with, from a transaction. */
function reviewOptions(tx: Transaction): ReviewOptions {
  return { ...tx.reading, verbosity: tx.preferences.get("verbosity") };
}

/** Alt+Shift+R (Option+Shift+R on a Mac) reads the whole expression. */
export const readAllCommand = defineKeyHandler({
  keys: "Alt+Shift+KeyR",
  handle: (_press, tx) =>
    tx.announce(readAll(tx.state, tx.config, reviewOptions(tx))),
});

/**
 * Alt+Shift+W (Option+Shift+W on a Mac) says where the caret is: the slots
 * it's in, then its neighbors.
 */
export const whereAmICommand = defineKeyHandler({
  keys: "Alt+Shift+KeyW",
  handle: (_press, tx) =>
    tx.announce(whereAmI(tx.state, tx.config, reviewOptions(tx))),
});

/** The review commands, in order. */
export const reviewKeyHandlers: readonly KeyHandler[] = [
  readAllCommand,
  whereAmICommand,
];
