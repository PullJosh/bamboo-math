import { defineKeyHandler, type KeyHandler } from "../key-handler.js";
import {
  readAll,
  readCurrentSlot,
  readSelection,
  whereAmI,
  type ReviewOptions,
} from "../review.js";
import { preferenceValues } from "../preferences.js";
import { preferencesSection, reviewSection } from "../shortcuts.js";
import type { NavigationConfig } from "../config.js";
import type { InputState } from "../state.js";
import type { Transaction } from "../transaction.js";

// The review commands (#76): key handlers that change nothing and announce
// part of the input. Alt+Shift+letter, which is Option+Shift+letter on a
// Mac, matched by the physical key, since Option changes `key` (ADR 0009).
// An input that reads nothing aloud has nothing to say, so they take no
// action there.

/**
 * Announces what `reading` gives, read with the transaction's readers at
 * the user's verbosity, or takes no action when the input reads nothing.
 */
function announceReading(
  tx: Transaction,
  reading: (
    state: InputState,
    config: NavigationConfig,
    options: ReviewOptions,
  ) => string,
): void {
  if (!tx.reading) return;
  const verbosity = tx.preferences.get("verbosity");
  tx.announce(reading(tx.state, tx.config, { ...tx.reading, verbosity }));
}

/** Alt+Shift+R (Option+Shift+R on a Mac) reads the whole expression. */
export const readAllCommand = defineKeyHandler({
  help: { name: "Read all", section: reviewSection },
  keys: "Alt+Shift+KeyR",
  handle: (_press, tx) => announceReading(tx, readAll),
});

/**
 * Alt+Shift+W (Option+Shift+W on a Mac) says where the caret is: the slots
 * it's in, then its neighbors.
 */
export const whereAmICommand = defineKeyHandler({
  help: { name: "Where am I", section: reviewSection },
  keys: "Alt+Shift+KeyW",
  handle: (_press, tx) => announceReading(tx, whereAmI),
});

/**
 * Alt+Shift+C (Option+Shift+C on a Mac) reads the slot the caret is in: its
 * name, then its contents. With a slot range, it reads the bead whose slots
 * are selected.
 */
export const readSlotCommand = defineKeyHandler({
  help: { name: "Read slot", section: reviewSection },
  keys: "Alt+Shift+KeyC",
  handle: (_press, tx) => announceReading(tx, readCurrentSlot),
});

/**
 * Alt+Shift+E (Option+Shift+E on a Mac) reads what the selection covers, or
 * says "nothing selected".
 */
export const readSelectionCommand = defineKeyHandler({
  help: { name: "Read selection", section: reviewSection },
  keys: "Alt+Shift+KeyE",
  handle: (_press, tx) => announceReading(tx, readSelection),
});

/**
 * Alt+Shift+V (Option+Shift+V on a Mac) changes the verbosity user
 * preference to the next value the input allows, from verbose to brief to
 * superbrief and round again, and announces the new value. With only one
 * value allowed, it takes no action, so the key press goes on to the next
 * key handler.
 */
export const cycleVerbosity = defineKeyHandler({
  help: { name: "Cycle verbosity", section: preferencesSection },
  keys: "Alt+Shift+KeyV",
  handle: (_press, tx) => {
    const allowed = tx.preferences.allowed("verbosity");
    const values = preferenceValues.verbosity.filter((value) =>
      allowed.includes(value),
    );
    if (values.length < 2) return;
    const current = values.indexOf(tx.preferences.get("verbosity"));
    const next = values[(current + 1) % values.length]!;
    tx.preferences.set("verbosity", next);
    tx.announce(next);
  },
});

/**
 * Alt+Shift+H (Option+Shift+H on a Mac) and Ctrl+/ open the help screen
 * (ADR 0022). To leave help out, filter this key handler out: the input then
 * drops its hint naming the help key, and the keys reach the page.
 */
export const showHelpKeyHandler = defineKeyHandler({
  help: { name: "Help", section: reviewSection },
  keys: ["Alt+Shift+KeyH", "Ctrl+/"],
  handle: (_press, tx) => tx.showHelp(),
});

/** The review commands, cycling verbosity and help, in order. */
export const reviewKeyHandlers: readonly KeyHandler[] = [
  readAllCommand,
  whereAmICommand,
  readSlotCommand,
  readSelectionCommand,
  cycleVerbosity,
  showHelpKeyHandler,
];
