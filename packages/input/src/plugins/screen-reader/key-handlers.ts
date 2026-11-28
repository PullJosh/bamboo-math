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

/**
 * AI-GENERATED DESCRIPTION: The review command for Alt+Shift+R (Option+Shift+R
 * on a Mac), which reads the input's whole contents at the user's verbosity
 * without changing anything.
 *
 * Like the other review commands, it matches the physical R key, and it
 * takes no action in an input that reads nothing aloud. The help screen
 * lists it as "Read all".
 */
export const readAllCommand = reviewCommand("Read all", "R", readAll);

/**
 * AI-GENERATED DESCRIPTION: The review command for Alt+Shift+W (Option+Shift+W
 * on a Mac), which says where the caret is: the slots it's nested in, then
 * what's on either side of it. The help screen lists it as "Where am I".
 */
export const whereAmICommand = reviewCommand("Where am I", "W", whereAmI);

/**
 * AI-GENERATED DESCRIPTION: The review command for Alt+Shift+C (Option+Shift+C
 * on a Mac), which reads the name and contents of the slot the caret is in.
 *
 * With a slot range selected, it reads the whole bead whose slots are
 * selected. The help screen lists it as "Read slot".
 */
export const readSlotCommand = reviewCommand("Read slot", "C", readCurrentSlot);

/**
 * AI-GENERATED DESCRIPTION: The review command for Alt+Shift+E (Option+Shift+E
 * on a Mac), which reads what the selection covers, or says "nothing
 * selected". The help screen lists it as "Read selection".
 */
export const readSelectionCommand = reviewCommand(
  "Read selection",
  "E",
  readSelection,
);

/**
 * AI-GENERATED DESCRIPTION: The key handler for Alt+Shift+V (Option+Shift+V on
 * a Mac), which changes the user's verbosity preference to the next value
 * the input allows and announces it.
 *
 * It goes from verbose to brief to superbrief and back to verbose, skipping
 * values the input author doesn't allow. With only one value allowed, it
 * ignores the key press. The help screen lists it as "Cycle verbosity".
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
 * AI-GENERATED DESCRIPTION: The key handler for Alt+Shift+H (Option+Shift+H on
 * a Mac) and Ctrl+/, which opens the help screen.
 *
 * To leave the help screen out, filter this key handler out of the plugin's
 * key handlers. The input then also drops the hint that names the help key,
 * and these keys go on to the page.
 */
export const showHelpKeyHandler = defineKeyHandler({
  help: { name: "Help", section: reviewSection },
  keys: ["Alt+Shift+KeyH", "Ctrl+/"],
  handle: (_press, tx) => tx.showHelp(),
});

/**
 * AI-GENERATED DESCRIPTION: The key handlers {@link screenReader} brings:
 * {@link readAllCommand}, {@link whereAmICommand}, {@link readSlotCommand},
 * {@link readSelectionCommand}, {@link cycleVerbosity} and
 * {@link showHelpKeyHandler}, in that order.
 */
export const reviewKeyHandlers: readonly KeyHandler[] = [
  readAllCommand,
  whereAmICommand,
  readSlotCommand,
  readSelectionCommand,
  cycleVerbosity,
  showHelpKeyHandler,
];
