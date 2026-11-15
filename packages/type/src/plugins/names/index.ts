import {
  defaultNameParselet,
  defineNameParselet,
  longestNameAt,
  type KnownFunction,
  type NameParseletOptions,
} from "@math-libraries/strands";
import { definePlugin } from "../../plugin.js";
import type { RunReader } from "../../reading.js";

// The `names` plugin (ADR 0029), made with the same public exports plugin
// authors use.

/**
 * The functions by default, each typed name with how it's said: every one of
 * the `knownFunctions`. Spread them into the `names` plugin's `functions` to
 * add or replace names.
 */
export const defaultFunctions: Readonly<Record<KnownFunction, string>> = {
  sin: "sine",
  cos: "cosine",
  tan: "tangent",
  sec: "secant",
  csc: "cosecant",
  cot: "cotangent",
  arcsin: "arc sine",
  arccos: "arc cosine",
  arctan: "arc tangent",
  sinh: "hyperbolic sine",
  cosh: "hyperbolic cosine",
  tanh: "hyperbolic tangent",
  sech: "hyperbolic secant",
  csch: "hyperbolic cosecant",
  coth: "hyperbolic cotangent",
  log: "log",
  ln: "natural log",
  exp: "exp",
};

/**
 * A run reader for the names the name parselet finds, so each is read aloud
 * as what it's parsed as: a function as how it's said ("sin" is "sine"), and
 * a declared symbol as it's typed. Names match as parsing finds them
 * (`longestNameAt`), and a declared symbol wins over a function of the same
 * length: "sinx" is "sine x", and "cost" is "cosine t" unless `cost` is
 * declared.
 *
 * Not exported from the package: the `names` plugin gives this and the name
 * parselet the same names, and a reader made apart from the parselet could
 * read a name aloud as a function it isn't parsed as.
 */
export function nameReader(
  functions: Readonly<Record<string, string>>,
  symbols: readonly string[] = [],
): RunReader {
  const typed = [...symbols, ...Object.keys(functions)];
  return {
    read(strand, start) {
      const name = longestNameAt(strand, start, typed);
      if (name === undefined) return undefined;
      const speech = symbols.includes(name) ? name : functions[name]!;
      return { length: [...name].length, speech: [speech] };
    },
  };
}

/** Reads the `defaultFunctions`. */
export const defaultNameReader = nameReader(defaultFunctions);

/** What the `names` plugin takes. */
export interface NamesOptions extends Omit<NameParseletOptions, "functions"> {
  /**
   * The names that are functions, each with how it's said, as in
   * `{ ...defaultFunctions, lcm: "L C M" }`. They're parsed and read aloud
   * alike: a name left out is letters to both. One of the `knownFunctions` is
   * its known constant, and any other a function with no known meaning. By
   * default, `defaultFunctions`.
   */
  functions?: Readonly<Record<string, string>>;
}

/**
 * Names: what letters and the characters `π` and `∞` name, parsed and read
 * aloud from the same options so the two always agree. The `functions`, such
 * as `sin`, are functions; `π`, `∞` and the `constants` are constants; and
 * each of the `symbols` is one symbol. Any other letter is a symbol of its
 * own, and letters side by side multiply.
 */
export const names = definePlugin("names", (options?: NamesOptions) => {
  if (!options) {
    return {
      parselets: [defaultNameParselet],
      runReaders: [defaultNameReader],
    };
  }
  const { functions = defaultFunctions, ...nameOptions } = options;
  return {
    parselets: [
      defineNameParselet({
        ...nameOptions,
        functions: Object.keys(functions),
      }),
    ],
    runReaders: [nameReader(functions, nameOptions.symbols)],
  };
});
