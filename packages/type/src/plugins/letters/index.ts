import {
  defaultLetterParselet,
  defineLetterParselet,
  longestNameAt,
  type FunctionName,
  type LetterParseletOptions,
} from "@math-libraries/strands";
import { definePlugin } from "../../plugin.js";
import type { RunReader } from "../../reading.js";

// The `letters` plugin (ADR 0029), made with the same public exports plugin
// authors use.

/**
 * The function names read by default, each typed name with how it's said:
 * every one of the `functionNames` parsing finds, so what's read as "sine"
 * is what's parsed as sine. Spread them into `defineFunctionNames` to add or
 * replace names.
 */
export const defaultFunctionNames: Readonly<Record<FunctionName, string>> = {
  sin: "sine",
  cos: "cosine",
  tan: "tangent",
  sec: "secant",
  csc: "cosecant",
  cot: "cotangent",
  arcsin: "arc sine",
  arccos: "arc cosine",
  arctan: "arc tangent",
  log: "log",
  ln: "natural log",
  exp: "exp",
};

/**
 * Defines a run reader for function names typed as letters, such as "sin"
 * read as "sine". Names match anywhere in a run of chars, case-sensitively,
 * the longest name first, as parsing finds them (`longestNameAt`): "sinx" is
 * "sine x", and "cost" is "cosine t".
 *
 * Only the shared `functionNames` are parsed as functions. Any other name
 * given here, such as `sinh`, is only read aloud: parsing reads its letters
 * as symbols.
 *
 * `letters` takes the multi-letter `symbolNames` given to the letter
 * parselet (its options object will do), so a declared name is read as the
 * one symbol it's parsed as: with `cost` declared, "cost" is "cost", not
 * "cosine t". As in parsing, a declared name wins over a function name of
 * the same length.
 */
export function defineFunctionNames(
  names: Readonly<Record<string, string>>,
  letters: Pick<LetterParseletOptions, "symbolNames"> = {},
): RunReader {
  const symbolNames = letters.symbolNames ?? [];
  const typed = [...symbolNames, ...Object.keys(names)];
  return {
    read(strand, start) {
      const name = longestNameAt(strand, start, typed);
      if (name === undefined) return undefined;
      const speech = symbolNames.includes(name) ? name : names[name]!;
      return { length: [...name].length, speech: [speech] };
    },
  };
}

/** Reads the `defaultFunctionNames`. */
export const defaultFunctionNameReader =
  defineFunctionNames(defaultFunctionNames);

/** What the `letters` plugin takes. */
export interface LettersOptions extends LetterParseletOptions {
  /**
   * The function names read aloud, each typed name with how it's said. By
   * default, `defaultFunctionNames`.
   */
  functionNames?: Readonly<Record<string, string>>;
}

/**
 * Letters: each a symbol, or a constant as `constants` says, and function
 * names, parsed and read aloud. A multi-letter name in `symbolNames` is one
 * symbol, both parsed and read aloud as one.
 */
export const letters = definePlugin("letters", (options?: LettersOptions) => {
  if (!options) {
    return {
      parselets: [defaultLetterParselet],
      runReaders: [defaultFunctionNameReader],
    };
  }
  const { functionNames = defaultFunctionNames, ...letterOptions } = options;
  return {
    parselets: [defineLetterParselet(letterOptions)],
    runReaders: [defineFunctionNames(functionNames, letterOptions)],
  };
});
