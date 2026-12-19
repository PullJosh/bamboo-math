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
 * The options {@link readStrand} takes, all of
 * them optional. `plugins`, `grammar`, `overrides` and `structsContext` are
 * the options of the same names an input takes, with the same defaults, so
 * a strand is read as an input made with them reads it.
 */
export interface ReadStrandOptions<
  Plugins extends PluginList = readonly MathPlugin[],
> {
  /**
   * The plugins whose bead types and run readers
   * read the strand. Defaults to `[defaults()]`.
   */
  plugins?: Plugins;
  /**
   * The grammar pieces the strand is parsed with,
   * which decide which runs of letters are names. Defaults to
   * `[defaultGrammar()]`. With `null`, the strand isn't parsed.
   */
  grammar?: readonly GrammarPiece[] | null;
  /**
   * Replacements for how bead types are read
   * aloud, keyed by bead type name, as an input's `overrides` are.
   */
  overrides?: NoInfer<Overrides<Plugins>>;
  /**
   * What symbols mean when the strand is parsed,
   * such as which names are functions. Defaults to an empty context.
   */
  structsContext?: Context;
  /** How much the reading says. Defaults to `"verbose"`. */
  verbosity?: Verbosity;
}

// #245: the reading an input gives its whole contents, with no input, so
// math shown some other way is read the same.
/**
 * Reads a strand aloud and returns the words, as an
 * input made with the same options reads its contents when it takes focus,
 * or when the user asks it to read all. It needs no DOM, so it runs on a
 * server too.
 *
 * Use it to name math that's shown without an input, such as an element's
 * `aria-label`, so screen reader users hear it as they would in an input.
 * An empty strand is read as "blank".
 *
 * @throws If a bead in the strand has a bead type none of the plugins
 * defines, or one whose reading doesn't name one of its slots.
 *
 * @example
 * ```ts
 * import { readStrand } from "@bamboo-math/input";
 * import { bead, char } from "@bamboo-math/strands";
 *
 * const strand = [..."sinx"].map((value) => bead(char, { value }));
 * readStrand(strand); // → "sine x"
 * readStrand(strand, { grammar: null }); // → "s i n x"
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
