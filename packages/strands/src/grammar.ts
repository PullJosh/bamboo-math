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
 * The multi-letter names a grammar's parselets
 * find in runs of letters, besides the function names in the structs
 * `Context`. Anything else that splits letters into names, such as an
 * input's screen reader, should read the same names so that it agrees with
 * the parse.
 */
export interface GrammarNames {
  /**
   * Variable names with more than one letter, such as `"cost"`. If a function
   * has the same name, the variable wins, unless the function requires
   * parentheses and is followed by them.
   */
  readonly symbols: readonly string[];
}

/**
 * What a grammar piece adds to a grammar. Every
 * field is optional, and {@link resolveGrammar} combines each field across
 * all the pieces.
 */
export interface GrammarPieceContents {
  /**
   * The piece's parsing rules, called parselets. The parser tries them in this
   * order. A rule marked `fallback: true` waits until every other rule in the
   * whole grammar, from any piece, has been tried.
   */
  parselets?: readonly WithFallback<StructsParselet>[];
  /**
   * Rules for the opposite direction: they turn parsed math back into what a
   * person would type, for {@link writeStrand}. They're tried in this order.
   * Leave them out if you only need to parse.
   */
  writers?: readonly StructsWriter[];
  /**
   * Extra names the piece recognizes in runs of letters. Listing them here
   * doesn't make the parser recognize them. It lets other code, such as an
   * input's screen reader, treat the same letters as one name.
   */
  names?: Partial<GrammarNames>;
  /**
   * The kinds of bead that the piece's parselets handle, such as `"fraction"`.
   * If no piece in the grammar lists a bead's type, the parser reports that
   * bead as an `unsupported` issue. You don't need to list plain characters.
   */
  beadTypes?: readonly string[];
}

/**
 * Holds the rules for one kind of notation, such as fractions or brackets. You
 * combine several pieces into a complete grammar with {@link resolveGrammar},
 * or pass a list of them to a math input as its `grammar`.
 *
 * You rarely write one by hand. Call a function that makes one, such as
 * {@link defaultGrammar} or {@link fractionsGrammar}, or define your own with
 * {@link defineGrammarPiece}.
 *
 * A piece can also be a preset, which is a bundle of other pieces, as
 * `defaultGrammar()` is. A preset has only a `name` and `pieces`, and no rules
 * of its own.
 */
export interface GrammarPiece<
  Name extends string = string,
> extends GrammarPieceContents {
  /**
   * The piece's name, such as `"fractions"`. Two pieces in a grammar can't have
   * the same one.
   */
  readonly name: Name;
  /**
   * For a preset, the pieces it bundles, in order. Other pieces don't have
   * this.
   */
  readonly pieces?: readonly GrammarPiece[];
}

/**
 * The type of functions that make grammar pieces, such as
 * {@link fractionsGrammar} and {@link defaultGrammar}. A grammar piece holds
 * the parsing rules for one kind of notation. You get one of these functions
 * from {@link defineGrammarPiece} or {@link defineGrammarPreset}, and rarely
 * need to name the type.
 *
 * Call the function to make the piece, with an options object if it takes one.
 * The function's own `name` is the piece's name, which is how a preset knows
 * which options belong to which piece.
 */
export type GrammarPieceFactory<
  Name extends string = string,
  Options extends object | undefined = object | undefined,
> = ComposableFactory<Name, Options, GrammarPiece<Name>>;

/**
 * Adds your own notation to the parser. You give it a name and some parsing
 * rules (called parselets), and it returns a function that makes a grammar
 * piece. Call that function and pass the result to {@link resolveGrammar},
 * usually next to {@link defaultGrammar}.
 *
 * The function works like the built-in ones, such as `fractionsGrammar()`: you
 * have to call it even when it takes no options, and you can include it in a
 * preset with {@link defineGrammarPreset}.
 *
 * @param name A name for the piece. It must differ from every other piece in
 *   the same grammar, including built-in ones such as `"numbers"`.
 * @param makeFn Returns the piece's rules. It receives the options that the
 *   returned function is called with, or `undefined` when there are none.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import { symbol } from "@bamboo-math/structs";
 * import {
 *   defineGrammarPiece,
 *   defaultGrammar,
 *   isChar,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 *
 * // Make `?` a variable named "unknown".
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
 * Bundles several grammar pieces into one, so they can be turned on, off or
 * configured together. Each piece holds the parsing rules for one kind of
 * notation. {@link defaultGrammar} is a preset made this way. Make your own
 * when you want to reuse the same combination in several places.
 *
 * It returns a function that makes the preset. That function takes an object
 * with one optional key for each piece, named after the piece. `false` leaves
 * the piece out, `true` includes it with its usual settings, and an object is
 * passed to it as its options.
 *
 * @param name A name for the preset. It must differ from the names of all the
 *   other pieces and presets it's used with.
 * @param factories The functions that make the pieces, such as
 *   `numbersGrammar`, not yet called. If two pieces have rules for the same
 *   math, the later one is tried first.
 * @param defaults Settings for pieces that the caller doesn't mention, in the
 *   same shape as the preset's options. For example, `{ brackets: false }`
 *   leaves brackets out unless the caller asks for them. By default, every
 *   piece is included.
 *
 * @example
 * ```ts
 * import {
 *   bracketsGrammar,
 *   defineGrammarPreset,
 *   namesGrammar,
 *   numbersGrammar,
 * } from "@bamboo-math/strands";
 *
 * const basicGrammar = defineGrammarPreset("basic", [
 *   numbersGrammar,
 *   namesGrammar,
 *   bracketsGrammar,
 * ]);
 *
 * // Use it without brackets, and with "cost" as a variable.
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
 * Holds a complete set of rules for turning typed math into its meaning, and
 * back. Get one from {@link resolveGrammar}, then pass its `parselets` to
 * {@link parseStructs} and its `writers` to {@link writeStrand}.
 *
 * It doesn't depend on a math input, so a server can parse what someone typed
 * with the same rules that the input used.
 */
export interface Grammar {
  /**
   * The parsing rules, in the order they're tried. Pass them to
   * {@link parseStructs}. The last one reports any kind of bead that the
   * grammar doesn't handle as an `unsupported` issue.
   */
  readonly parselets: readonly StructsParselet[];
  /**
   * The rules for turning parsed math back into what a person would type, in
   * the order they're tried. Pass them to {@link writeStrand}.
   */
  readonly writers: readonly StructsWriter[];
  /** The multi-letter names that the grammar's pieces recognize, combined. */
  readonly names: GrammarNames;
  /**
   * The kinds of bead that the grammar's pieces handle, such as `"fraction"`,
   * combined.
   */
  readonly beadTypes: readonly string[];
}

/**
 * Turns a list of grammar pieces into a grammar that's ready to use. Each piece
 * holds the rules for one kind of notation, and the result has the `parselets`
 * you need to call {@link parseStructs}. Most apps need only
 * `resolveGrammar([defaultGrammar()])`.
 *
 * Math inputs do this for you. Their `grammar` setting takes the list of pieces
 * itself.
 *
 * To add notation, put your own piece after {@link defaultGrammar}. To replace
 * a built-in piece, turn it off and add yours:
 * `resolveGrammar([defaultGrammar({ names: false }), myNames()])`.
 *
 * When several rules could apply to the same math, the first one tried wins:
 *
 * - Rules from later pieces are tried before rules from earlier ones, so your
 *   additions take priority over the defaults.
 * - Within a piece, rules are tried in the order they're listed.
 * - Rules marked `fallback` are tried after all the others, in that same order.
 *
 * @param pieces The pieces to combine, such as `[defaultGrammar()]`. A preset
 *   counts as all of the pieces inside it.
 *
 * @throws {Error} If two pieces have the same name, including presets and the
 *   pieces inside them.
 *
 * @example
 * ```ts
 * import {
 *   chars,
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 *
 * const grammar = resolveGrammar([defaultGrammar()]);
 * const { result } = parseStructs(chars("2x+1"), grammar.parselets, {});
 * // result → the sum of 2x and 1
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
