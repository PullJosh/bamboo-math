import {
  flattenParts,
  inPriorityOrder,
  nameFactory,
  presetParts,
  type ComposableFactory,
  type PresetOptions,
  type WithFallback,
} from "@math-libraries/parse";
import type { StructsParselet } from "./parselets/shared.js";
import { defineUnclaimedBeadParselet } from "./parselets/unsupported-bead/index.js";

// Grammars: what beads mean, apart from the plugins that say what can be
// typed (ADR 0031 of the input package). A grammar is made of grammar pieces, as an input is made
// of plugins, and combines with the same rules: unique names, presets,
// `replace` and `rename`, and later pieces win.

/**
 * The names a grammar's parselets find in a run of letters beside the
 * structs `Context`'s function names, the longest first (see
 * `longestNameAt`): its declared symbols, each of which wins over a function
 * of the same name. Readers that find names in runs of letters, such as an
 * input's run readers, find them from these and the context's functions
 * (root ADR 0002), so they find what the parselets do.
 */
export interface GrammarNames {
  readonly symbols: readonly string[];
}

/** What a grammar piece brings to a grammar. */
export interface GrammarPieceContents {
  /**
   * Its parselets. The one listed first wins over the piece's others, and
   * one marked `fallback` is tried after every parselet that isn't.
   */
  parselets?: readonly WithFallback<StructsParselet>[];
  /** The names its parselets find in a run of letters. */
  names?: Partial<GrammarNames>;
  /**
   * The bead types its parselets give a meaning to, such as `"fraction"`. A
   * bead of a type no piece claims, other than a char, is `unsupported`.
   */
  beadTypes?: readonly string[];
}

/**
 * A grammar piece: a name, unique in the grammar, and what it brings. A
 * grammar preset brings nothing of its own, only its pieces.
 */
export interface GrammarPiece<
  Name extends string = string,
> extends GrammarPieceContents {
  readonly name: Name;
  /** A preset's pieces, in order. Only presets have them. */
  readonly pieces?: readonly GrammarPiece[];
  /**
   * Set by `replace`: this piece takes the place of the earlier piece with
   * its name.
   */
  readonly replaces?: true;
}

/** Makes a grammar piece, configured by at most one options object. */
export type GrammarPieceFactory<
  Name extends string = string,
  Options extends object | undefined = object | undefined,
> = ComposableFactory<Name, Options, GrammarPiece<Name>>;

/**
 * Defines a grammar piece, made by calling the factory this returns, even
 * with no options: `fractionsGrammar()`. `makeFn` takes the options the
 * factory is called with, if any, and returns what the piece brings.
 */
export function defineGrammarPiece<
  const Name extends string,
  Options extends object | undefined = undefined,
>(
  name: Name,
  makeFn: (options?: Options) => GrammarPieceContents,
): GrammarPieceFactory<Name, Options> {
  return nameFactory(name, (options?: Options) => ({
    ...makeFn(options),
    name,
  })) as GrammarPieceFactory<Name, Options>;
}

/**
 * Defines a grammar preset: a grammar piece made of the pieces `factories`
 * make, in that order, which brings nothing of its own. Its options are
 * generated from its pieces': `defaultGrammar({ brackets: false, names: {
 * symbols: ["cost"] } })` turns `brackets` off and passes `{ symbols:
 * ["cost"] }` to `names`. `defaults` are the preset's own options, used for
 * each piece its options don't name, as in `definePreset`.
 */
export function defineGrammarPreset<
  const Name extends string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any options
  const Factories extends readonly GrammarPieceFactory<string, any>[],
>(
  name: Name,
  factories: Factories,
  defaults: PresetOptions<Factories> = {},
): GrammarPieceFactory<Name, PresetOptions<Factories>> {
  return nameFactory(
    name,
    (options?: PresetOptions<Factories>): GrammarPiece<Name> => ({
      name,
      pieces: presetParts(factories, options, defaults),
    }),
  ) as GrammarPieceFactory<Name, PresetOptions<Factories>>;
}

/**
 * A grammar, combined from its pieces: the parselets beads are parsed with,
 * in the order they're tried, and the names they find in runs of letters.
 * Make one with `resolveGrammar`, and parse with its parselets:
 * `parseStructs(strand, grammar.parselets, context)`.
 */
export interface Grammar {
  readonly parselets: readonly StructsParselet[];
  readonly names: GrammarNames;
  /** The bead types its pieces claim. */
  readonly beadTypes: readonly string[];
}

/**
 * Combines grammar pieces into one grammar. Presets are flattened into their
 * pieces, in order, and each `replace(…)` takes its target's place. The
 * parselets are in priority order: a later piece's win, and within a piece
 * the one listed first; those marked `fallback` come after all others, by
 * the same rule, and last of all a catch-all that makes any bead of a type no
 * piece claims `unsupported` (see `defineUnclaimedBeadParselet`). The names
 * and bead types are every piece's. Throws if two pieces share a
 * name, presets included, or if a replacement has no earlier piece to
 * replace.
 */
export function resolveGrammar(pieces: readonly GrammarPiece[]): Grammar {
  const { leaves } = flattenParts(pieces, {
    parts: (piece) => piece.pieces,
    noun: "grammar piece",
  });
  const beadTypes = leaves.flatMap((piece) => piece.beadTypes ?? []);
  return {
    parselets: [
      ...inPriorityOrder(leaves, (piece) => piece.parselets),
      defineUnclaimedBeadParselet(beadTypes),
    ],
    beadTypes,
    names: {
      symbols: leaves.flatMap((piece) => piece.names?.symbols ?? []),
    },
  };
}
