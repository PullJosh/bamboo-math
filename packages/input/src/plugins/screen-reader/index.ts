import { reviewKeyHandlers } from "./key-handlers.js";
import { definePlugin } from "../../plugin.js";
import {
  defaultNameReader,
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
   * name as it's typed, such as `{ ...defaultSpokenFunctions, lcm: "L C M" }`.
   *
   * This only says how a name is spoken. Whether a run of letters is a
   * function name is decided by the grammar and the structs context, so a
   * name they don't treat as a function is read letter by letter. A function
   * name missing from this map is read as it's typed.
   *
   * @defaultValue {@link defaultSpokenFunctions}
   */
  spokenFunctions?: Readonly<Record<string, string>>;
}

/**
 * AI-GENERATED DESCRIPTION: The plugin that brings the keys for screen reader
 * users and the run readers that read numbers and names as whole words.
 *
 * Its keys are the review commands (read all, where am I, read slot, read
 * selection), {@link cycleVerbosity}, and {@link showHelpKeyHandler}, which
 * opens the help screen. Its run readers read "312" as one number, "3 5/8"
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
        ? defineNameReader(options.spokenFunctions)
        : defaultNameReader,
    ],
  }),
);
