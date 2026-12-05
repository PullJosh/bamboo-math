import {
  flattenParts,
  inPriorityOrder,
  nameFactory,
  presetParts,
  type ComposableFactory,
  type PresetOptions,
  type WithFallback,
} from "./compose.js";
import type { StructsParselet } from "./syntax/shared.js";
import type { StructsWriter } from "./write-strand.js";
import { defineUnclaimedBeadParselet } from "./syntax/unsupported-bead/parse.js";

// Grammars: what beads mean, apart from the plugins that say what can be
// typed (ADR 0031 of the input package). A grammar is made of grammar pieces, as an input is made
// of plugins, and combines with the same rules: unique names, presets, and
// later pieces win.

// Function names are declared once, in the structs context: root ADR 0002.
/**
 * AI-GENERATED DESCRIPTION: The multi-letter names a grammar's parselets
 * find in runs of letters, besides the function names in the structs
 * `Context`. Anything else that splits letters into names, such as an
 * input's screen reader, should read the same names so that it agrees with
 * the parse.
 */
export interface GrammarNames {
  /**
   * AI-GENERATED DESCRIPTION: Multi-letter symbols, such as `"cost"`, that
   * are read as one symbol instead of a product of letters. A symbol wins
   * over a function of the same name.
   */
  readonly symbols: readonly string[];
}

/**
 * AI-GENERATED DESCRIPTION: What a grammar piece adds to a grammar. Every
 * field is optional, and {@link resolveGrammar} combines each field across
 * all the pieces.
 */
export interface GrammarPieceContents {
  /**
   * AI-GENERATED DESCRIPTION: The piece's parselets. Within a piece, one
   * listed earlier is tried before one listed later. A parselet marked
   * `fallback` is tried only after every parselet in the grammar that isn't.
   */
  parselets?: readonly WithFallback<StructsParselet>[];
  /**
   * AI-GENERATED DESCRIPTION: The piece's writers, which write the structs
   * its parselets read back out as beads, for {@link writeStrand}. Within a
   * piece, one listed earlier is tried before one listed later.
   */
  writers?: readonly StructsWriter[];
  /** AI-GENERATED DESCRIPTION: Names the piece's parselets find in runs of letters. */
  names?: Partial<GrammarNames>;
  /**
   * AI-GENERATED DESCRIPTION: The names of the bead types the piece's
   * parselets read, such as `"fraction"`. When no piece in the grammar
   * claims a bead's type, the parse reports the bead as `unsupported`. Char
   * beads don't need claiming.
   */
  beadTypes?: readonly string[];
}

/**
 * AI-GENERATED DESCRIPTION: A named bundle of parselets for one way of
 * writing something, such as numbers or brackets, ready to be combined into
 * a grammar by {@link resolveGrammar}. Make one by calling a factory from
 * {@link defineGrammarPiece} or {@link defineGrammarPreset}, such as
 * `fractionsGrammar()`. A preset's own contents are empty; it brings only
 * its `pieces`.
 */
export interface GrammarPiece<
  Name extends string = string,
> extends GrammarPieceContents {
  /** AI-GENERATED DESCRIPTION: The piece's name, which must be unique in a grammar. */
  readonly name: Name;
  /** AI-GENERATED DESCRIPTION: A preset's pieces, in order. Only presets have them. */
  readonly pieces?: readonly GrammarPiece[];
}

/**
 * AI-GENERATED DESCRIPTION: A function that makes a grammar piece, taking at
 * most one options object. It carries the piece's `name`, so a preset can
 * find the piece's options before the piece is made.
 */
export type GrammarPieceFactory<
  Name extends string = string,
  Options extends object | undefined = object | undefined,
> = ComposableFactory<Name, Options, GrammarPiece<Name>>;

/**
 * AI-GENERATED DESCRIPTION: Defines a grammar piece and returns its factory.
 * Call the factory to make the piece, even when it takes no options, as in
 * `fractionsGrammar()`. `makeFn` receives the options the factory was called
 * with, or `undefined`, and returns what the piece adds to a grammar.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@math-libraries/parse";
 * import { symbol } from "@math-libraries/structs";
 * import {
 *   defineGrammarPiece,
 *   defaultGrammar,
 *   isChar,
 *   resolveGrammar,
 * } from "@math-libraries/strands";
 *
 * // `?` is a symbol named "unknown".
 * const unknowns = defineGrammarPiece("unknowns", () => ({
 *   parselets: [
 *     defineLeafParselet({
 *       parse: (reader) =>
 *         reader.consume(isChar("?")) ? symbol("unknown") : undefined,
 *     }),
 *   ],
 * }));
 *
 * const grammar = resolveGrammar([defaultGrammar(), unknowns()]);
 * ```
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
 * AI-GENERATED DESCRIPTION: Defines a grammar preset, a grammar piece made
 * of other pieces in the order `factories` lists them. The preset's options
 * object has one key per piece: `false` leaves that piece out, and an object
 * is passed to the piece's factory. `defaults` are used for each piece the
 * options don't mention.
 *
 * @example
 * ```ts
 * import {
 *   bracketsGrammar,
 *   defineGrammarPreset,
 *   namesGrammar,
 *   numbersGrammar,
 * } from "@math-libraries/strands";
 *
 * const basicGrammar = defineGrammarPreset("basic", [
 *   numbersGrammar,
 *   namesGrammar,
 *   bracketsGrammar,
 * ]);
 *
 * basicGrammar({ brackets: false, names: { symbols: ["cost"] } });
 * ```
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
 * AI-GENERATED DESCRIPTION: What beads mean, as one value: the parselets
 * beads are parsed with, the names found in runs of letters, and the bead
 * types the parselets read. Make one with {@link resolveGrammar} and parse
 * with {@link parseStructs}. A server can parse with the same grammar as an
 * input, without the input.
 */
export interface Grammar {
  /**
   * AI-GENERATED DESCRIPTION: Every piece's parselets in the order they are
   * tried, ending with one that reports beads of unclaimed types as
   * `unsupported`.
   */
  readonly parselets: readonly StructsParselet[];
  /**
   * AI-GENERATED DESCRIPTION: Every piece's writers in the order they are
   * tried, the same order as the parselets: pass them to
   * {@link writeStrand}.
   */
  readonly writers: readonly StructsWriter[];
  /** AI-GENERATED DESCRIPTION: The names of every piece, combined. */
  readonly names: GrammarNames;
  /** AI-GENERATED DESCRIPTION: The bead types every piece claims, combined. */
  readonly beadTypes: readonly string[];
}

/**
 * AI-GENERATED DESCRIPTION: Combines grammar pieces into a grammar. Presets
 * are expanded into their pieces. To use your own piece in place of a
 * preset's, leave the preset's out with `false` in its options and add
 * yours: `resolveGrammar([defaultGrammar({ names: false }), myNames()])`.
 *
 * The parselets are put in the order they are tried. A later piece's
 * parselets are tried before an earlier piece's, and within a piece they
 * keep their listed order. Parselets marked `fallback` follow all the
 * others, in the same order among themselves. Last comes a parselet that
 * reports a bead of a type no piece claims as `unsupported`.
 *
 * @throws {Error} If two pieces, presets included, have the same name.
 *
 * @example
 * ```ts
 * import {
 *   chars,
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@math-libraries/strands";
 *
 * const grammar = resolveGrammar([defaultGrammar()]);
 * const result = parseStructs(chars("2x+1"), grammar.parselets, {});
 * ```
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
    writers: inPriorityOrder(leaves, (piece) => piece.writers),
    beadTypes,
    names: {
      symbols: leaves.flatMap((piece) => piece.names?.symbols ?? []),
    },
  };
}
