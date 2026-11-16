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

/** What the `screenReader` plugin takes. */
export interface ScreenReaderOptions {
  /**
   * How function names are said, as in `{ ...defaultSpokenFunctions, lcm:
   * "L C M" }`. Which names are functions is the grammar's to say: one it
   * doesn't parse as a function is read as letters, and a function with no
   * spoken form is read as it's typed. By default, `defaultSpokenFunctions`.
   */
  spokenFunctions?: Readonly<Record<string, string>>;
}

/**
 * The screen reader's review commands, verbosity and the help screen, and
 * the run readers that read a run of beads as one, which the chunk keys move
 * past as one too: numbers ("312", "3.14"), mixed numbers, negative signs,
 * and the names the input's grammar finds, such as "sin".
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
