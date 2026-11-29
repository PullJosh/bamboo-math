import { reviewKeyHandlers } from "./key-handlers.js";
import { definePlugin } from "../../plugin.js";
import {
  defaultNameReader,
  defaultSpokenFunctions,
  defineNameReader,
  mixedNumberReader,
  negativeReader,
  numberReader,
} from "./run-readers.js";

// The `screenReader` plugin (ADR 0029), made with the same public exports plugin
// authors use.

/** AI-GENERATED DESCRIPTION: Options for the {@link screenReader} plugin. */
export interface ScreenReaderOptions {
  /**
   * AI-GENERATED DESCRIPTION: How function names are read aloud, keyed by the
   * name as it's typed, such as `{ lcm: "L C M" }`.
   *
   * The map adds to the defaults, which say known functions as words, such
   * as "sine" for `sin` and "natural log" for `ln`: an entry adds a name or
   * replaces a default one, and `null` removes a default, so the name is read
   * as it's typed.
   *
   * This only says how a name is spoken. Whether a run of letters is a
   * function name is decided by the grammar and the structs context, so a
   * name they don't treat as a function is read letter by letter. A function
   * name with no spoken form is read as it's typed.
   */
  spokenFunctions?: Readonly<Record<string, string | null>>;
}

/**
 * AI-GENERATED DESCRIPTION: The plugin that brings the keys for screen reader
 * users and the run readers that read numbers and names as whole words.
 *
 * Its keys are the review commands (read all, where am I, read slot, read
 * selection), a key that cycles the verbosity, and a key that opens the help
 * screen. Its run readers read "312" as one number, "3 5/8"
 * as a mixed number, a minus sign after an operator as "negative", and
 * function names such as "sin" as words. The chunk keys move past whatever a
 * run reader reads as one, so leaving this plugin out also changes what they
 * move past.
 */
export const screenReader = definePlugin(
  "screenReader",
  (options?: ScreenReaderOptions) => ({
    keyHandlers: reviewKeyHandlers,
    runReaders: [
      mixedNumberReader,
      numberReader,
      negativeReader,
      options?.spokenFunctions
        ? defineNameReader(withDefaults(options.spokenFunctions))
        : defaultNameReader,
    ],
  }),
);

/**
 * AI-GENERATED DESCRIPTION: `spokenFunctions` added to the defaults, leaving
 * out the ones it sets to `null`.
 */
function withDefaults(
  spokenFunctions: Readonly<Record<string, string | null>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries({ ...defaultSpokenFunctions, ...spokenFunctions }).filter(
      (entry): entry is [string, string] => entry[1] !== null,
    ),
  );
}
