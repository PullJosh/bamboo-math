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

/**
 * Changes how the {@link screenReader} plugin speaks. Pass these options to it
 * directly, or through the defaults, as in `defaults({ screenReader: { … } })`.
 */
export interface ScreenReaderOptions {
  /**
   * What screen readers say for the name of a function. Each entry maps the
   * name as it's typed to the words to say, such as `{ lcm: "L C M" }`.
   *
   * Common functions already have entries, such as "sine" for `sin` and
   * "natural log" for `ln`. Yours are added to those, or replace them. Set a
   * name to `null` to remove its built-in entry, so that it's said as it's
   * typed.
   *
   * This doesn't make a name into a function. An input treats `lcm` as three
   * separate letters, and reads it that way, until you declare it as a function
   * in the input's `structsContext`.
   */
  spokenFunctions?: Readonly<Record<string, string | null>>;
}

/**
 * Makes a math input read aloud more naturally, and gives screen reader users
 * keys to explore it. It's included in `defaults()`, and an input should have
 * it unless you're replacing it with something of your own.
 *
 * An input still speaks without this plugin, but it reads numbers one digit at
 * a time and function names letter by letter. With it, 312 is read as one
 * number, 3⅝ as "3 and five eighths", the minus sign in −2 as "negative", and
 * `sin` as "sine".
 *
 * It adds these keys. On a Mac, use Option in place of Alt.
 *
 * - Alt+Shift+R reads everything in the input.
 * - Alt+Shift+W says where the caret is.
 * - Alt+Shift+C reads the part the caret is in, such as a numerator.
 * - Alt+Shift+E reads what's selected.
 * - Alt+Shift+V changes how much detail is spoken, and says the new setting.
 * - Alt+Shift+H or Ctrl+/ opens a help screen that lists the input's keys.
 *
 * What's read as one word is also moved past as one, by Ctrl+Left and
 * Ctrl+Right (Option on a Mac). So leaving this plugin out changes how those
 * keys move for everyone.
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
 * `spokenFunctions` added to the defaults, leaving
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
