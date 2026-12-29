import {
  parse,
  type Fragment,
  type Issue,
  type Parselet,
  type SourceMapEntry,
  type SourceRange,
} from "@bamboo-math/parse";
import { bead as makeBead, type BeadOf, type BeadType } from "./bead-type.js";
import { unread } from "./bead-types.js";
import {
  flattenParts,
  inPriorityOrder,
  nameFactory,
  presetParts,
  type ComposableFactory,
  type PresetOptions,
  type WithFallback,
} from "./compose.js";
import { isBead } from "./known-bead-types.js";
import type { LayoutNode, SlotAddressOf, SlotArrayItem } from "./layout.js";
import { slotStrand, type PathStep, type SlotAddress } from "./position.js";
import type { Bead, Strand } from "./strand.js";

// Flat formats: ways of writing a strand as one line of text, each made of
// pieces that both read and write (root ADR 0006). Pieces combine as grammar
// pieces do. Reading runs the pieces' parselets with the parse core. Writing
// runs their writers, each of which knows only its own bead, and the format
// joins what they write.

/**
 * One item of a format's text, such as a LaTeX command, as the format's
 * `tokenize` makes them. It says which characters of the text it came from,
 * and a format adds whatever else its parselets need.
 */
export interface FormatToken {
  /** Where the token starts, counted in characters of the text. */
  readonly start: number;
  /** Where the token ends: the index after its last character. */
  readonly end: number;
}

/** The multi-letter names a format finds in runs of letters. */
export interface FormatNames {
  /**
   * Function names, such as `"sin"`. Pass the names of the structs
   * `Context`'s functions (`functionsOf`).
   */
  readonly functions: readonly string[];
  /**
   * Multi-letter symbols, such as `"cost"`. Pass the grammar's
   * `names.symbols`.
   */
  readonly symbols: readonly string[];
}

/** Options for reading and writing with a {@link Format}. */
export interface FormatOptions {
  /**
   * The names to find in runs of letters. What a format does with them is up
   * to it. Without any, every letter stands on its own.
   */
  readonly names?: Partial<FormatNames>;
}

/** Options for {@link Format.read}. */
export interface FormatReadOptions extends FormatOptions {
  /**
   * Whether to give beads even for text that doesn't read whole, as an editor
   * for the text needs while it's being typed. Problems are still reported in
   * `issues`. What's around a problem keeps its structure: something missing
   * becomes an empty slot, and each part that can't be read becomes an
   * {@link unread} bead that holds its text. Defaults to `false`.
   */
  readonly recover?: boolean;
}

/** What every part of a format knows. */
export interface FormatContext {
  /** The names to find in runs of letters, empty lists if none were given. */
  readonly names: FormatNames;
}

/** What a format's parselets read as `reader.context`. */
export interface FormatReadContext extends FormatContext {
  /**
   * Set while the format reads text that has a problem and was asked to
   * `recover`. A parselet that would decline can then return beads instead:
   * an empty slot for something that's missing, or {@link FormatRecovery.unread}
   * for text it can't read. What no parselet reads becomes unread beads
   * anyway, but only the parselet around a problem can keep its structure.
   */
  readonly recovering?: FormatRecovery;
}

/** What a parselet can use while its format recovers. */
export interface FormatRecovery {
  /**
   * An {@link unread} bead for the text from the start of `first` to the end
   * of `last`, or of `first` alone. The parselet must have taken those tokens.
   */
  unread(first: FormatToken, last?: FormatToken): Strand;
}

/**
 * Where a word can be found in a run of letters: `"alone"` if the whole run
 * has to be the word, as `pi` must be so that `spin` stays four letters, or
 * `"anywhere"` if it can have other letters beside it, as `sin` in `xsin`.
 */
export type FormatWordPlace = "alone" | "anywhere";

/** What a format's `tokenize` knows besides the text. */
export interface FormatTokenizeContext extends FormatContext {
  /** The words of all the format's pieces, a later piece's winning. */
  readonly words: ReadonlyMap<string, FormatWordPlace>;
}

/** What a format's `join` knows about the strand it's joining. */
export interface FormatJoinContext<
  SlotOptions = unknown,
> extends FormatContext {
  /**
   * What the writer of the bead around this strand passed for its slot, or
   * `undefined` if it passed nothing or this is the root strand.
   */
  readonly slot: SlotOptions | undefined;
}

/** A bead with what its writer wrote for it, as a format's `join` gets it. */
export interface WrittenBead<Written> {
  readonly bead: Bead;
  readonly written: Written;
}

/**
 * Writes one of a bead's slots, already joined. A slot is named by its
 * {@link SlotAddress}, or just its name when it isn't in a slot array. An
 * absent optional slot is written as an empty strand is. `options` go to the
 * format's `join`.
 *
 * @throws {Error} If the bead has no such slot.
 */
export type WriteSlot<
  Written,
  SlotOptions = unknown,
  Address = string | SlotAddress,
> = (slot: Address, options?: SlotOptions) => Written;

/**
 * Writes the beads of one bead type in a format. It describes only its own
 * bead: anything that depends on the beads beside it, such as parentheses
 * around it, is added by the format's `join`. A bead is written as it was
 * typed, whether or not the contents parse.
 *
 * To have the bead's slots and properties checked, make one with the
 * format's {@link FormatFactory.defineWriter | defineWriter}.
 */
export type FormatWriter<Written, SlotOptions = unknown> = (
  bead: Bead,
  write: WriteSlot<Written, SlotOptions>,
) => Written;

/**
 * How a bead type's slots are named to a writer made for it: by address, or
 * by name for a slot that isn't in a slot array.
 */
export type WritableSlot<Layout extends LayoutNode> =
  SlotAddressOf<Layout> | NameOfSlot<SlotAddressOf<Layout>>;

type NameOfSlot<Address> = Address extends { array: string }
  ? never
  : Address extends { slot: infer Name }
    ? Name
    : never;

/**
 * What a format piece adds to its format. Every field is optional. A piece
 * with only writers can be written but not read, and the other way around.
 */
export interface FormatPieceContents<
  Token extends FormatToken,
  Written,
  SlotOptions = unknown,
> {
  /**
   * The piece's parselets, which read tokens into beads. Within a piece, one
   * listed earlier is tried before one listed later. A parselet marked
   * `fallback` is tried only after every parselet in the format that isn't.
   */
  parselets?: readonly WithFallback<
    Parselet<Token, Strand, FormatReadContext>
  >[];
  /**
   * Words the piece's parselets read that are made of letters, with where each
   * can be found. They're for a format whose words look like any other
   * letters, as `sqrt` does in plain text: its `tokenize` finds them. LaTeX has
   * no use for them, since its commands start with a backslash.
   */
  words?: Readonly<Record<string, FormatWordPlace>>;
  /** The piece's writers, keyed by the name of the bead type each writes. */
  writers?: Readonly<Record<string, FormatWriter<Written, SlotOptions>>>;
}

/**
 * How one construct, such as fractions, is read and written in one format.
 * Make one by calling a factory from the format's
 * {@link FormatFactory.definePiece | definePiece} or
 * {@link FormatFactory.definePreset | definePreset}. A preset's own contents
 * are empty; it brings only its `pieces`.
 *
 * With no type arguments it's a piece of any format, for lists that mix them.
 */
export interface FormatPiece<
  FormatName extends string = string,
  Name extends string = string,
  /* eslint-disable @typescript-eslint/no-explicit-any -- any format's pieces */
  Token extends FormatToken = any,
  Written = any,
  SlotOptions = any,
  /* eslint-enable @typescript-eslint/no-explicit-any */
> extends FormatPieceContents<Token, Written, SlotOptions> {
  /** The piece's name, which must be unique among a format's pieces. */
  readonly name: Name;
  /** The name of the format the piece was made for. */
  readonly format: FormatName;
  /** A preset's pieces, in order. Only presets have them. */
  readonly pieces?: readonly FormatPiece<
    FormatName,
    string,
    Token,
    Written,
    SlotOptions
  >[];
}

/**
 * A function that makes a format piece, taking at most one options object. It
 * carries the piece's `name`, so a preset can find the piece's options before
 * the piece is made.
 */
export type FormatPieceFactory<
  FormatName extends string = string,
  Name extends string = string,
  Options extends object | undefined = object | undefined,
  /* eslint-disable @typescript-eslint/no-explicit-any -- any format's pieces */
  Token extends FormatToken = any,
  Written = any,
  SlotOptions = any,
  /* eslint-enable @typescript-eslint/no-explicit-any */
> = ComposableFactory<
  Name,
  Options,
  FormatPiece<FormatName, Name, Token, Written, SlotOptions>
>;

/**
 * What {@link Format.read} returns. Every range in it counts characters of
 * the text, with an empty `path`, so `text.slice(range.start, range.end)` is
 * the text it covers.
 */
export interface FormatReadResult {
  /**
   * The beads the text reads into. If there are any issues, it's `undefined`,
   * or what could be recovered if that was asked for.
   */
  readonly result: Strand | undefined;
  /** Everything that kept the text from reading, in order. */
  readonly issues: readonly Issue[];
  /** The pieces of the text that read when the whole didn't, in order. */
  readonly fragments: readonly Fragment<Strand>[];
  /**
   * Which part of the text each strand of beads came from. If the text was
   * recovered, it's about the recovered beads.
   */
  readonly sourceMap: readonly SourceMapEntry<Strand>[];
}

/** Options for a {@link Format.read} that always gives a strand. */
export interface RecoveringReadOptions extends FormatReadOptions {
  readonly recover: true;
}

/** What {@link Format.read} returns when it's asked to recover. */
export interface RecoveredReadResult extends FormatReadResult {
  /** The beads the text reads into, empty for empty text. */
  readonly result: Strand;
}

/** A bead that a format couldn't write, as {@link Format.write} reports it. */
export interface FormatWriteIssue {
  /**
   * No piece of the format has a writer for the bead's type, or it's an
   * {@link unread} bead from another format.
   */
  readonly kind: "unwritten";
  /** The name of the bead's type. */
  readonly beadType: string;
  /** The steps to the strand that holds the bead. */
  readonly path: readonly PathStep[];
  /** The bead's index in that strand. */
  readonly index: number;
}

/** What {@link Format.write} returns. */
export interface FormatWriteResult {
  /**
   * The text. A bead the format couldn't write is written as its slots'
   * contents.
   */
  readonly result: string;
  /** The beads that couldn't be written. Empty when all of them were. */
  readonly issues: readonly FormatWriteIssue[];
}

/** Another way to spell a format's text, such as Braille ASCII for Nemeth. */
export interface FormatSpelling {
  /** What users see it called, such as `"Braille ASCII"`. */
  readonly name: string;
  /** Spells text of the format this way. The format has to read the result. */
  spell(text: string): string;
}

/**
 * A way of writing a strand as one line of text, such as LaTeX, with the
 * pieces it was made with. It turns text into beads and beads into text, and
 * never says what they mean: that's a grammar's job.
 */
export interface Format {
  /** The format's name, such as `"latex"`. */
  readonly name: string;
  /** The names of the bead types the format has writers for. */
  readonly beadTypes: readonly string[];
  /**
   * The text spelled the way the format writes it, as Nemeth's Braille ASCII
   * is as Unicode braille. It reads the same, and every character keeps its
   * place, so an editor can respell text while it's being typed. Most formats
   * have one spelling, and return the text as it is.
   */
  respell(text: string): string;
  /**
   * Another spelling the text can be copied in, for software that can't read
   * the usual one. Most formats have none.
   */
  readonly otherSpelling?: FormatSpelling;
  /**
   * Reads text into beads. It doesn't throw because of what's in the text:
   * anything that doesn't read is reported in `issues`. With `recover`, there's
   * always a result.
   */
  read(text: string, options: RecoveringReadOptions): RecoveredReadResult;
  read(text: string, options?: FormatReadOptions): FormatReadResult;
  /**
   * Writes beads as text. A bead no piece has a writer for is written as its
   * slots' contents and reported in `issues`. An {@link unread} bead is
   * written back exactly by its own format, and left out by any other.
   */
  write(strand: Strand, options?: FormatOptions): FormatWriteResult;
  /**
   * The format with more pieces, which win over the ones it has. Pieces made
   * for other formats are ignored, so a mixed list, such as every piece an
   * app's plugins bring, can be given to each format. A piece takes the place
   * of an earlier one with the same name.
   */
  with(pieces: readonly FormatPiece[]): Format;
}

/** What {@link defineFormat} needs to know about a format. */
export interface FormatDefinition<
  Token extends FormatToken,
  Written,
  SlotOptions = unknown,
> {
  /**
   * Splits text into the tokens the parselets read. Text it leaves out, such
   * as whitespace, is in no range that {@link Format.read} returns, except in
   * the middle of one.
   */
  tokenize(text: string, context: FormatTokenizeContext): readonly Token[];
  /**
   * Joins the written beads of one strand, in order. Everything that depends
   * on what's beside a bead belongs here, such as parentheses that keep it
   * apart from its neighbors, or a run of letters that spell a name. The
   * strand can be empty.
   */
  join(
    beads: readonly WrittenBead<Written>[],
    context: FormatJoinContext<SlotOptions>,
  ): Written;
  /**
   * Writes a bead no piece has a writer for, from its slots' contents in the
   * order the bead holds them. Keep them together, such as in parentheses, if
   * what's beside the bead could otherwise change what they mean.
   */
  contents(slots: readonly Written[], bead: Bead): Written;
  /**
   * Writes the text of an {@link unread} bead of this format, exactly as it
   * is: what a writer would return for it.
   */
  unread(text: string): Written;
  /** The finished text of what `join` returned for the root strand. */
  text(written: Written): string;
  /**
   * Spells text the way the format writes it, for a format that reads more
   * than one spelling. The result has to read the same as the text and be as
   * long, with every character in its place.
   */
  respell?(text: string): string;
  /** Another spelling users can copy the text in, if the format has one. */
  otherSpelling?: FormatSpelling;
}

/**
 * A flat format, as {@link defineFormat} returns it. Call it with a list of
 * pieces to get a {@link Format} that reads and writes. Its `define…`
 * functions make the format's pieces, and can be exported on their own.
 */
export interface FormatFactory<
  FormatName extends string,
  Token extends FormatToken,
  Written,
  SlotOptions = unknown,
> {
  /**
   * Makes a format from its pieces. Presets are expanded into theirs. A later
   * piece's parselets are tried before an earlier one's, and its writers are
   * used instead of an earlier one's for the same bead type.
   *
   * @throws {Error} If two pieces, presets included, have the same name, or a
   *   piece was made for another format.
   */
  (
    pieces: readonly FormatPiece<
      FormatName,
      string,
      Token,
      Written,
      SlotOptions
    >[],
  ): Format;
  /** The format's name. */
  readonly name: FormatName;
  /**
   * Defines a piece of this format and returns its factory. Call the factory
   * to make the piece, even when it takes no options.
   */
  readonly definePiece: <
    const Name extends string,
    Options extends object | undefined = undefined,
  >(
    name: Name,
    makeFn: (
      options?: Options,
    ) => FormatPieceContents<Token, Written, SlotOptions>,
  ) => FormatPieceFactory<
    FormatName,
    Name,
    Options,
    Token,
    Written,
    SlotOptions
  >;
  /**
   * Defines a piece made of other pieces, in the order `factories` lists
   * them. Its options have one key per piece: `false` leaves that piece out,
   * and an object is passed to the piece's factory. `defaults` are used for
   * each piece the options don't mention.
   */
  readonly definePreset: <
    const Name extends string,
    const Factories extends readonly FormatPieceFactory<
      FormatName,
      string,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any options
      any,
      Token,
      Written,
      SlotOptions
    >[],
  >(
    name: Name,
    factories: Factories,
    defaults?: PresetOptions<Factories>,
  ) => FormatPieceFactory<
    FormatName,
    Name,
    PresetOptions<Factories>,
    Token,
    Written,
    SlotOptions
  >;
  /**
   * Defines a writer for the beads of `type`, with the bead and the slots it
   * writes checked against the bead type, so a misspelled slot is a type
   * error.
   */
  readonly defineWriter: <T extends BeadType>(
    type: T,
    writer: (
      bead: BeadOf<T>,
      write: WriteSlot<Written, SlotOptions, WritableSlot<T["layout"]>>,
    ) => Written,
  ) => FormatWriter<Written, SlotOptions>;
}

/**
 * Defines a flat format: a way of writing beads as one line of text and
 * reading them back. The built-in formats are made with it, and so is one of
 * your own, such as Typst.
 *
 * A format is made of pieces, each with the parselets and writers for one
 * construct. `definition` holds what the pieces share. `Written` is what
 * writers return and `join` joins. It can be a string, or hold more, such as
 * whether the text needs parentheses beside something else. `SlotOptions` is
 * what a writer can tell `join` about one of its slots.
 *
 * @example
 * ```ts
 * import {
 *   defineJuxtapositionParselet,
 *   defineLeafParselet,
 * } from "@bamboo-math/parse";
 * import {
 *   bead,
 *   char,
 *   chars,
 *   defineFormat,
 *   fraction,
 * } from "@bamboo-math/strands";
 *
 * // `<1|2>` is a fraction, and anything else is a character.
 * const angle = defineFormat("angle", {
 *   tokenize: (text) =>
 *     [...text].map((value, i) => ({ value, start: i, end: i + 1 })),
 *   join: (beads): string => beads.map(({ written }) => written).join(""),
 *   contents: (slots) => slots.join(""),
 *   unread: (text) => text,
 *   text: (written) => written,
 * });
 *
 * const characters = angle.definePiece("characters", () => ({
 *   parselets: [
 *     defineLeafParselet({
 *       parse(reader) {
 *         const token = reader.consume(({ value }) => !"<|>".includes(value));
 *         return token && chars(token.value);
 *       },
 *     }),
 *     defineJuxtapositionParselet({
 *       bindingPower: 0,
 *       combine: (left, right) => [...left, ...right],
 *     }),
 *   ],
 *   writers: { char: angle.defineWriter(char, (b) => b.properties.value) },
 * }));
 *
 * const fractions = angle.definePiece("fractions", () => ({
 *   parselets: [
 *     defineLeafParselet({
 *       parse(reader) {
 *         if (!reader.consume(({ value }) => value === "<")) return undefined;
 *         const numerator = reader.parseRight();
 *         if (!numerator || !reader.consume(({ value }) => value === "|")) {
 *           return undefined;
 *         }
 *         const denominator = reader.parseRight();
 *         if (!denominator || !reader.consume(({ value }) => value === ">")) {
 *           return undefined;
 *         }
 *         return [bead(fraction, {}, { numerator, denominator })];
 *       },
 *     }),
 *   ],
 *   writers: {
 *     fraction: angle.defineWriter(
 *       fraction,
 *       (_, write) => `<${write("numerator")}|${write("denominator")}>`,
 *     ),
 *   },
 * }));
 *
 * const format = angle([characters(), fractions()]);
 * const { result } = format.read("x+<1|2>");
 * if (result) format.write(result).result; // → "x+<1|2>"
 * ```
 */
export function defineFormat<
  const FormatName extends string,
  Token extends FormatToken,
  Written,
  SlotOptions = unknown,
>(
  name: FormatName,
  definition: FormatDefinition<Token, Written, SlotOptions>,
): FormatFactory<FormatName, Token, Written, SlotOptions> {
  type Piece = FormatPiece<FormatName, string, Token, Written, SlotOptions>;

  const leavesOf = (pieces: readonly Piece[]): readonly Piece[] =>
    flattenParts(pieces, {
      parts: (piece) => piece.pieces,
      noun: "format piece",
    }).leaves;

  /** The format made of `pieces`, none of them presets. */
  function formatOf(pieces: readonly Piece[]): Format {
    const parselets = inPriorityOrder(pieces, (piece) => piece.parselets);
    const writers = new Map(
      pieces.flatMap((piece) => Object.entries(piece.writers ?? {})),
    );
    const words = new Map(
      pieces.flatMap((piece) => Object.entries(piece.words ?? {})),
    );
    return {
      name,
      beadTypes: [...writers.keys()],
      respell: (text) => definition.respell?.(text) ?? text,
      ...(definition.otherSpelling && {
        otherSpelling: definition.otherSpelling,
      }),
      read: ((text: string, options?: FormatReadOptions) => {
        const context = contextOf(options);
        const tokens = definition.tokenize(text, { ...context, words });
        const strict = readTokens(tokens, parselets, context);
        return strict.result || !options?.recover
          ? strict
          : {
              ...strict,
              ...recoverTokens(name, text, tokens, parselets, context),
            };
      }) as Format["read"],
      write: (strand, options) =>
        writeText(name, strand, definition, writers, contextOf(options)),
      with(added) {
        const all = new Map(pieces.map((piece) => [piece.name, piece]));
        for (const piece of added) {
          if (piece.format !== name) continue;
          for (const leaf of leavesOf([piece as Piece])) {
            // Taken out first, so that it goes after every earlier piece.
            all.delete(leaf.name);
            all.set(leaf.name, leaf);
          }
        }
        return formatOf([...all.values()]);
      },
    };
  }

  const make = (pieces: readonly Piece[]): Format => {
    for (const piece of pieces) {
      if (piece.format !== name) {
        throw new Error(
          `The format piece "${piece.name}" is for the format ` +
            `"${piece.format}", not "${name}".`,
        );
      }
    }
    return formatOf(leavesOf(pieces));
  };
  Object.defineProperty(make, "name", { value: name });

  return Object.assign(make, {
    definePiece: (
      pieceName: string,
      makeFn: (options?: never) => object,
    ): unknown =>
      nameFactory(pieceName, (options?: never) => ({
        ...makeFn(options),
        name: pieceName,
        format: name,
      })),
    definePreset: (
      pieceName: string,
      factories: readonly ((options?: never) => Piece)[],
      defaults: object = {},
    ): unknown =>
      nameFactory(pieceName, (options?: object) => ({
        name: pieceName,
        format: name,
        pieces: presetParts(factories, options, defaults),
      })),
    defineWriter: (_type: BeadType, writer: unknown): unknown => writer,
  }) as unknown as FormatFactory<FormatName, Token, Written, SlotOptions>;
}

function contextOf({ names }: FormatOptions = {}): FormatContext {
  return {
    names: { functions: names?.functions ?? [], symbols: names?.symbols ?? [] },
  };
}

// Reading

function readTokens<Token extends FormatToken>(
  tokens: readonly Token[],
  parselets: readonly Parselet<Token, Strand, FormatReadContext>[],
  context: FormatContext,
): FormatReadResult {
  const { result, issues, fragments, sourceMap } = parse(
    tokens,
    parselets,
    context,
  );
  return {
    result,
    issues: issues.map((issue) => ({
      ...issue,
      range: textRangeOf(tokens, issue.range),
    })),
    fragments: fragments.map((fragment) => ({
      ...fragment,
      range: textRangeOf(tokens, fragment.range),
    })),
    sourceMap: entriesInText(tokens, sourceMap),
  };
}

/**
 * The beads of text that doesn't read whole, and where they came from. It's
 * read again with parselets
 * that may recover, and whatever still isn't read becomes unread beads.
 */
function recoverTokens<Token extends FormatToken>(
  formatName: string,
  text: string,
  tokens: readonly Token[],
  parselets: readonly Parselet<Token, Strand, FormatReadContext>[],
  context: FormatContext,
): Pick<RecoveredReadResult, "result" | "sourceMap"> {
  const recovering: FormatRecovery = {
    unread: (first, last = first) => [
      makeBead(unread, {
        format: formatName,
        text: text.slice(first.start, last.end),
      }),
    ],
  };
  const { result, fragments, sourceMap } = parse(tokens, parselets, {
    ...context,
    recovering,
  });
  const entries = entriesInText(tokens, sourceMap);
  if (result) return { result, sourceMap: entries };
  const beads: Bead[] = [];
  let gap = 0;
  const skipTo = (next: number) => {
    if (next <= gap) return;
    const unreadBeads = recovering.unread(tokens[gap]!, tokens[next - 1]);
    beads.push(...unreadBeads);
    entries.push({
      result: unreadBeads,
      range: textRangeOf(tokens, { path: [], start: gap, end: next }),
      parts: [],
    });
  };
  for (const fragment of fragments) {
    skipTo(fragment.range.start);
    beads.push(...fragment.result);
    gap = fragment.range.end;
  }
  skipTo(tokens.length);
  return {
    result: beads,
    sourceMap: entries.sort((a, b) => a.range.start - b.range.start),
  };
}

/**
 * A range of tokens as a range of characters of the text they came from. An
 * empty range sits at the start of the token after it, or at the end of the
 * last token if there's none after it. A text is never read with nested
 * sources, so the range's `path` is always empty.
 */
function textRangeOf(
  tokens: readonly FormatToken[],
  range: SourceRange,
): SourceRange {
  if (range.start === range.end) {
    const at = tokens[range.start]?.start ?? tokens.at(-1)?.end ?? 0;
    return { path: [], start: at, end: at };
  }
  return {
    path: [],
    start: tokens[range.start]!.start,
    end: tokens[range.end - 1]!.end,
  };
}

/**
 * Source map entries, and the entries inside them, with ranges in characters
 * of the text `tokens` came from. A long sum's entries nest as deep as it is
 * long, so this keeps its own list of them instead of recursing.
 */
function entriesInText(
  tokens: readonly FormatToken[],
  entries: readonly SourceMapEntry<Strand>[],
): SourceMapEntry<Strand>[] {
  // Every entry, each one before the entries inside it.
  const all = [...entries];
  for (const entry of all) all.push(...entry.parts);
  const converted = new Map<SourceMapEntry<Strand>, SourceMapEntry<Strand>>();
  for (const entry of all.reverse()) {
    converted.set(entry, {
      ...entry,
      range: textRangeOf(tokens, entry.range),
      ...(entry.inner && { inner: textRangeOf(tokens, entry.inner) }),
      parts: entry.parts.map((part) => converted.get(part)!),
    });
  }
  return entries.map((entry) => converted.get(entry)!);
}

// Writing

function writeText<Written, SlotOptions>(
  formatName: string,
  root: Strand,
  definition: Omit<FormatDefinition<never, Written, SlotOptions>, "tokenize">,
  writers: ReadonlyMap<string, FormatWriter<Written, SlotOptions>>,
  context: FormatContext,
): FormatWriteResult {
  /** The issues so far, by place, since a writer may write a slot twice. */
  const issues = new Map<string, FormatWriteIssue>();

  function reportUnwritten(
    { type: beadType }: Bead,
    path: readonly PathStep[],
    index: number,
  ): void {
    issues.set(JSON.stringify([path, index]), {
      kind: "unwritten",
      beadType,
      path,
      index,
    });
  }

  function writeStrandAt(
    strand: Strand,
    path: readonly PathStep[],
    slot: SlotOptions | undefined,
  ): Written {
    const beads = strand.flatMap((bead, index) => {
      if (bead.type !== unread.name) {
        return [{ bead, written: writeBead(bead, path, index) }];
      }
      if (bead.properties.format === formatName) {
        const text = bead.properties.text as string;
        return [{ bead, written: definition.unread(text) }];
      }
      reportUnwritten(bead, path, index);
      return [];
    });
    return definition.join(beads, { ...context, slot });
  }

  function writeBead(
    bead: Bead,
    path: readonly PathStep[],
    index: number,
  ): Written {
    const write: WriteSlot<Written, SlotOptions> = (slot, options) => {
      const address = typeof slot === "string" ? { slot } : slot;
      const strand = slotStrand(bead, address);
      if (strand === undefined) {
        throw new Error(
          `A "${bead.type}" bead has no slot at ${JSON.stringify(address)}.`,
        );
      }
      return writeStrandAt(
        strand ?? [],
        [...path, { bead: index, ...address }],
        options,
      );
    };
    const writer = writers.get(bead.type);
    if (writer) return writer(bead, write);
    reportUnwritten(bead, path, index);
    return definition.contents(
      presentSlots(bead).map((address) => write(address)),
      bead,
    );
  }

  const written = writeStrandAt(root, [], undefined);
  return { result: definition.text(written), issues: [...issues.values()] };
}

/**
 * The address of every slot a bead has, in the order it holds them, without
 * its absent optional slots. It's worked out from the bead alone, since its
 * bead type may not be known.
 */
function presentSlots(bead: Bead): SlotAddress[] {
  return Object.entries(bead.slots).flatMap(([name, contents]) => {
    if (contents === null) return [];
    const isStrand = (contents as readonly object[]).every(
      (item) => !Array.isArray(item) && isBead(item),
    );
    // An empty strand and an empty slot array look the same, and neither has
    // anything to write.
    if (isStrand) return [{ slot: name }];
    return (contents as SlotArrayItem[] | SlotArrayItem[][]).flatMap(
      (entry, i): SlotAddress[] =>
        Array.isArray(entry)
          ? entry.flatMap((item, col) =>
              Object.keys(item).map((slot) => ({
                array: name,
                row: i,
                col,
                slot,
              })),
            )
          : Object.keys(entry).map((slot) => ({ array: name, item: i, slot })),
    );
  });
}
