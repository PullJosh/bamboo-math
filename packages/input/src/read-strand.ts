import type { Context } from "@bamboo-math/structs";
import {
  defaultGrammar,
  resolveGrammar,
  type GrammarPiece,
  type Strand,
} from "@bamboo-math/strands";
import { parseContents } from "./parsing.js";
import {
  resolvePlugins,
  type MathPlugin,
  type Overrides,
  type PluginList,
  type UntypedOverrides,
} from "./plugin.js";
import type { InputConfig } from "./config.js";
import type { Verbosity } from "./preferences.js";
import { defaults } from "./presets/defaults.js";
import { readAloud } from "./reading.js";

/**
 * Changes which words {@link readStrand} gives for math, such as how much
 * detail they have. Every option can be left out. To get the same words as an
 * input you've customized, give both the same `plugins`, `grammar`, `overrides`
 * and `structsContext`.
 */
export interface ReadStrandOptions<
  Plugins extends PluginList = readonly MathPlugin[],
> {
  /**
   * The features that know how to say each structure, such as fractions. Each
   * is a plugin. Defaults to `[defaults()]`, which can say everything that can
   * be typed in a standard input.
   */
  plugins?: Plugins;
  /**
   * The rules for working out what the math means, as for {@link createInput}.
   * They decide which letters form a name, so that `sin` is said as "sine" and
   * not as three letters. Defaults to `[defaultGrammar()]`. With `null`,
   * letters are read one by one.
   */
  grammar?: readonly GrammarPiece[] | null;
  /**
   * Changes how a structure is spoken, by bead type (the name of its kind, such
   * as `fraction`), as for {@link createInput}.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  /**
   * What the names in the math stand for, such as whether `f` is a function.
   * Defaults to an empty context, in which only well-known functions such as
   * `sin` are.
   */
  structsContext?: Context;
  /**
   * How much to say, from `"verbose"` to `"superbrief"` (see
   * {@link Verbosity}). Defaults to `"verbose"`.
   */
  verbosity?: Verbosity;
}

// #245: the reading an input gives its whole contents, with no input, so
// math shown some other way is read the same.
/**
 * Turns math into the words a screen reader would say for it, such as
 * "StartFraction 1 Over x EndFraction". Use it to describe math that you show
 * some other way, such as in a picture: put the words in the picture's `alt`
 * text, or in an element's `aria-label`.
 *
 * You don't need it for math inputs or for {@link renderStatic}, which already
 * speak for themselves. The words are the same ones an input says when the user
 * moves to it. It works on a server as well as in a browser.
 *
 * @param strand - The math to describe, as a strand: Bamboo's list of typed
 *   characters and structures, such as an input's `value`. An empty one gives
 *   "blank".
 * @param options - Changes to how the math is read. The defaults match a
 *   standard input.
 * @returns The words, as one string.
 * @throws If the math uses a bead type (a kind of structure) that none of the
 *   plugins has, or one whose spoken form is missing the name of one of its
 *   slots.
 *
 * @example
 * ```ts
 * import { readStrand } from "@bamboo-math/input";
 * import { chars } from "@bamboo-math/strands";
 *
 * readStrand(chars("sinx")); // → "sine x"
 *
 * // Without a grammar, letters are read one by one.
 * readStrand(chars("sinx"), { grammar: null }); // → "s i n x"
 * ```
 */
export function readStrand<const Plugins extends PluginList>(
  strand: Strand,
  options: ReadStrandOptions<Plugins> = {},
): string {
  const { structsContext, verbosity = "verbose" } = options;
  const config = configOf(options);
  return readAloud(strand, config, {
    verbosity,
    parsed: () => parseContents(strand, config, structsContext),
    ...(structsContext && { structsContext }),
  });
}

/**
 * The config an input made with these options would have, for math that's
 * read or drawn without one (#245, #246).
 */
export function configOf(options: {
  plugins?: PluginList;
  grammar?: readonly GrammarPiece[] | null;
  overrides?: unknown;
}): InputConfig {
  const plugins: PluginList = options.plugins ?? [defaults()];
  const overrides = options.overrides as UntypedOverrides | undefined;
  const grammar =
    options.grammar === undefined ? [defaultGrammar()] : options.grammar;
  const { grammar: _, ...plugged } = resolvePlugins(plugins, overrides);
  return grammar ? { ...plugged, grammar: resolveGrammar(grammar) } : plugged;
}
