import { defineKeyHandler, type KeyHandler } from "../../key-handler.js";
import {
  readAll,
  readCurrentSlot,
  readSelection,
  whereAmI,
  type ReviewOptions,
} from "../../review.js";
import { preferenceValues } from "../../preferences.js";
import { preferencesSection, reviewSection } from "../../shortcuts.js";
import type { ReadingConfig } from "../../config.js";
import type { InputState } from "../../state.js";

// The review commands (#76): key handlers that change nothing and announce
// part of the input. Alt+Shift+letter, which is Option+Shift+letter on a
// Mac, matched by the physical key, since Option changes `key` (ADR 0009).
// An input that reads nothing aloud has nothing to say, so they take no
// action there.

/**
 * A review command: Alt+Shift and `letter`, by its physical key, announces
 * what `reading` gives, read with the config's readings at the user's
 * verbosity. It takes no action when the input reads nothing aloud.
 */
function reviewCommand(
  name: string,
  letter: string,
  reading: (
    state: InputState,
    config: ReadingConfig,
    options: ReviewOptions,
  ) => string,
): KeyHandler {
  return defineKeyHandler({
    help: { name, section: reviewSection },
    keys: `Alt+Shift+Key${letter}`,
    handle: (_press, tx) => {
      if (!tx.reading) return;
      const verbosity = tx.preferences.get("verbosity");
      const parsed = () => tx.parsed;
      const { structsContext } = tx;
      tx.announce(
        reading(tx.state, tx.config, {
          verbosity,
          parsed,
          ...(structsContext && { structsContext }),
        }),
      );
    },
  });
}

/** Alt+Shift+R (Option+Shift+R on a Mac) reads the whole expression. */
export const readAllCommand = reviewCommand("Read all", "R", readAll);

/**
 * Alt+Shift+W (Option+Shift+W on a Mac) says where the caret is: the slots
 * it's in, then its neighbors.
 */
export const whereAmICommand = reviewCommand("Where am I", "W", whereAmI);

/**
 * Alt+Shift+C (Option+Shift+C on a Mac) reads the slot the caret is in: its
 * name, then its contents. With a slot range, it reads the bead whose slots
 * are selected.
 */
export const readSlotCommand = reviewCommand("Read slot", "C", readCurrentSlot);

/**
 * Alt+Shift+E (Option+Shift+E on a Mac) reads what the selection covers, or
 * says "nothing selected".
 */
export const readSelectionCommand = reviewCommand(
  "Read selection",
  "E",
  readSelection,
);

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
