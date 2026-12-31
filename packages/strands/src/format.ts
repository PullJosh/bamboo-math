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
 * A `FormatToken` is one unit of text in a format such as LaTeX. In
 * `\frac{1}{2}`, for example, the command `\frac` is one token and each brace
 * is another. You only need this type when you write a format of your own with
 * {@link defineFormat}.
 *
 * Your format's `tokenize` function returns a list of tokens, and your parsing
 * rules then work through that list. Each token has to say where it is in the
 * text, so that Bamboo can report where a problem is. Add any other fields your
 * rules need, such as the token's kind and its characters.
 *
 * @example
 * ```ts
 * import type { FormatToken } from "@bamboo-math/strands";
 *
 * interface MyToken extends FormatToken {
 *   readonly kind: "command" | "character";
 *   readonly value: string;
 * }
 * ```
 */
export interface FormatToken {
  /** Where the token starts, as an index into the text. */
  readonly start: number;
  /** Where the token ends: the index just after its last character. */
  readonly end: number;
}

/**
 * `FormatNames` lists the names that are longer than one letter, such as `sin`.
 * Typed math doesn't mark them: `sinx` could be the sine of x, or four letters
 * multiplied together. With these lists, a text format knows which letters
 * belong together, so LaTeX writes `\sin x`.
 *
 * You pass the names as an option to a {@link Format}'s `read` and `write`. If
 * you write your own format, its functions get them as `context.names`.
 */
export interface FormatNames {
  /**
   * Names of functions, such as `"sin"`. For the functions your math is parsed
   * with, use `functionsOf` from `@bamboo-math/structs` and take each one's
   * `name`.
   */
  readonly functions: readonly string[];
  /**
   * Names of variables and other symbols that have more than one letter, such
   * as `"cost"`. If you have a {@link Grammar}, pass its `names.symbols`.
   */
  readonly symbols: readonly string[];
}

/**
 * `FormatOptions` are the options for converting typed math to text with a
 * {@link Format}, such as LaTeX. They're the second argument of its `write`.
 * Its `read`, which converts text to math, takes these and
 * {@link FormatReadOptions | one more}.
 *
 * @example
 * ```ts
 * import { latex } from "@bamboo-math/latex";
 * import { chars } from "@bamboo-math/strands";
 *
 * const typed = chars("sinx");
 *
 * latex().write(typed).result; // → "sinx"
 * latex().write(typed, { names: { functions: ["sin"] } }).result; // → "\\sin x"
 * ```
 */
export interface FormatOptions {
  /**
   * Names of more than one letter, such as `sin`, to look for in runs of
   * letters. Each format decides how to use them. LaTeX writes them as
   * commands, for example. If you leave them out, every letter stands on its
   * own.
   */
  readonly names?: Partial<FormatNames>;
}

/**
 * `FormatReadOptions` are the options for turning text into typed math with a
 * {@link Format}'s `read`, such as `latex().read(text, options)`.
 */
export interface FormatReadOptions extends FormatOptions {
  /**
   * Whether to return as much math as possible when part of the text can't be
   * understood. Turn it on for text that someone is still typing, such as in a
   * LaTeX editor. Defaults to `false`, which gives no result if there's any
   * problem.
   *
   * With `recover`, something missing becomes an empty slot, such as the
   * denominator in `\frac{1}`. Each part that can't be understood becomes an
   * {@link unread} bead that keeps its text. The rest comes out as normal.
   * Problems are listed in `issues` either way.
   */
  readonly recover?: boolean;
}

/**
 * `FormatContext` is the information that every function in a text format gets
 * while it converts between text and typed math. You only meet it when you
 * write your own format with {@link defineFormat}, or add notation to an
 * existing one.
 *
 * You'll receive one of the types that extend it: {@link FormatTokenizeContext}
 * in `tokenize`, {@link FormatReadContext} in parsing rules, and
 * {@link FormatJoinContext} in `join`.
 */
export interface FormatContext {
  /**
   * The names of more than one letter, such as `sin`, that the caller passed to
   * `read` or `write`. The lists are empty if there weren't any.
   */
  readonly names: FormatNames;
}

/**
 * `FormatReadContext` is what a parsing rule gets as `reader.context` while a
 * text format turns text into typed math. You need it when you write your own
 * format, or teach one such as LaTeX to read new notation.
 *
 * It tells your rule which names to look for, and whether it should work around
 * problems in the text instead of giving up.
 */
export interface FormatReadContext extends FormatContext {
  /**
   * Only set when the text has a problem and the caller asked to `recover` from
   * it. Otherwise it's `undefined`.
   *
   * A rule normally returns `undefined` when the text doesn't fit it. When this
   * is set, it can return beads instead: an empty slot for something that's
   * missing, or {@link FormatRecovery.unread | recovering.unread} for text it
   * can't understand. That keeps the structure around the problem. For example,
   * `\frac{1}` can still become a fraction, with an empty denominator.
   *
   * You don't have to handle it. Any text that no rule accepts becomes
   * {@link unread} beads anyway, but the structure around it is lost.
   */
  readonly recovering?: FormatRecovery;
}

/**
 * `FormatRecovery` helps a parsing rule keep going when it meets text that it
 * can't understand. You need it only when you write a text format, or add
 * notation to one, and want half-typed text to keep its structure.
 *
 * Your rule finds it at `reader.context.recovering`, which is set only while
 * the format is recovering from a problem. See {@link FormatReadContext}.
 */
export interface FormatRecovery {
  /**
   * Wraps text that your rule can't understand in an {@link unread} bead, so
   * that the text isn't lost. Your rule must already have consumed the tokens.
   *
   * @param first The first token of the text.
   * @param last The last token of the text. Leave it out when there's only one.
   * @returns A strand with the `unread` bead in it, ready to return or to put
   *   in a slot.
   */
  unread(first: FormatToken, last?: FormatToken): Strand;
}

/**
 * A `FormatWordPlace` says where a text format should recognize a word made of
 * ordinary letters. You need it when you add a word to a format such as plain
 * text, in the `words` of a {@link FormatPieceContents | format piece}.
 *
 * The trouble with words is that they can look like variables multiplied
 * together. There are two choices:
 *
 * - `"alone"` recognizes the word only when there are no other letters beside
 *   it. With `pi` set to this, `pi` is π, but `spin` stays four separate
 *   letters.
 * - `"anywhere"` recognizes it inside a longer run of letters too. With `sin`
 *   set to this, `xsin` is x followed by `sin`.
 */
export type FormatWordPlace = "alone" | "anywhere";

/**
 * `FormatTokenizeContext` is the second argument of a text format's `tokenize`
 * function, which splits text into tokens. You only need it when you write a
 * format of your own with {@link defineFormat}.
 *
 * It says which words to keep together as one token, instead of splitting them
 * into letters.
 */
export interface FormatTokenizeContext extends FormatContext {
  /**
   * The words that the format's pieces asked for in their `words`, such as
   * `sqrt`, each with where to recognize it. If two pieces list the same word,
   * the later piece's setting is used.
   */
  readonly words: ReadonlyMap<string, FormatWordPlace>;
}

/**
 * `FormatJoinContext` is the second argument of a text format's `join`
 * function, which combines the text of neighboring items into one piece. You
 * only need it when you write a format of your own with {@link defineFormat}.
 *
 * It tells `join` about the strand it's working on. A strand is one run of
 * typed math, such as the whole contents or a fraction's numerator.
 *
 * @typeParam SlotOptions The type of what a writer can pass along about a slot
 *   it writes. See {@link defineFormat}.
 */
export interface FormatJoinContext<
  SlotOptions = unknown,
> extends FormatContext {
  /**
   * What the writer of the surrounding bead passed as the second argument of
   * `write` for this slot. For example, a writer could pass `{ grouped: true }`
   * to say that it puts its own brackets around the slot. It's `undefined` if
   * the writer passed nothing, or if this is the outermost strand.
   */
  readonly slot: SlotOptions | undefined;
}

/**
 * A `WrittenBead` pairs a bead, which is one item of typed math, with what a
 * text format wrote for it. The format's `join` function receives a list of
 * these and combines them. You only need it when you write a format of your own
 * with {@link defineFormat}.
 *
 * @typeParam Written What the format's writers return, such as a string.
 */
export interface WrittenBead<Written> {
  /**
   * The original bead. Check it to decide what goes between neighbors, such as
   * whether two beads are both letters.
   */
  readonly bead: Bead;
  /** What the bead's writer returned. */
  readonly written: Written;
}

/**
 * `WriteSlot` is the type of the `write` function that a {@link FormatWriter}
 * receives. A writer turns one kind of bead, such as a fraction, into text. It
 * calls `write("numerator")` to get the text of the math inside.
 *
 * You need this when you write a text format, or teach one such as LaTeX to
 * write a new kind of bead.
 *
 * - The first argument says which slot you want. Usually that's its name. For
 *   one in a repeating group, such as the cells of a matrix, pass a
 *   {@link SlotAddress}.
 * - The second is optional, and is passed on to the format's `join` as
 *   `context.slot`. What it can hold depends on the format, and many formats
 *   don't use it.
 *
 * You get back the finished contents of the slot, ready to place in your own
 * output. An optional slot that isn't there gives the same as an empty one.
 *
 * @typeParam Written What the format's writers return, such as a string.
 * @typeParam SlotOptions The type of the second argument.
 * @typeParam Address The ways a slot can be named. A writer made with
 *   `defineWriter` accepts only the slots its bead has.
 *
 * @throws {Error} If the bead has no such slot.
 */
export type WriteSlot<
  Written,
  SlotOptions = unknown,
  Address = string | SlotAddress,
> = (slot: Address, options?: SlotOptions) => Written;

/**
 * A `FormatWriter` is a function that turns one kind of bead into text, such as
 * a fraction into `\frac{1}{2}`. You write one to teach a format, such as
 * LaTeX, about a kind of bead you made yourself, and put it in the `writers` of
 * a {@link FormatPieceContents | format piece}.
 *
 * It receives the bead, and a function that writes the math inside one of the
 * bead's slots. It returns the format's version of the bead: a string in the
 * simplest formats, or an object if the format needs to know more.
 *
 * Write only the bead itself. Anything that depends on its neighbors, such as
 * parentheses around it, is added afterward by the format. The math may be
 * unfinished, so expect empty slots.
 *
 * Make a writer with the format's `defineWriter`, such as `defineLatexWriter`,
 * to have TypeScript check the names of slots and properties. See
 * {@link FormatFactory.defineWriter}.
 *
 * @typeParam Written What the format's writers return, such as a string.
 * @typeParam SlotOptions What a writer can pass along about a slot. Many
 *   formats don't use it.
 *
 * @example
 * ```ts
 * import { defineLatexWriter } from "@bamboo-math/latex";
 * import { defineBeadType, row, slot } from "@bamboo-math/strands";
 *
 * const overline = defineBeadType({
 *   name: "overline",
 *   layout: row(slot("body")),
 * });
 *
 * const writeOverline = defineLatexWriter(overline, (_bead, write) => [
 *   "\\overline{",
 *   write("body"),
 *   "}",
 * ]);
 * ```
 */
export type FormatWriter<Written, SlotOptions = unknown> = (
  bead: Bead,
  write: WriteSlot<Written, SlotOptions>,
) => Written;

/**
 * `WritableSlot` lists the slots of one kind of bead that a writer can ask for,
 * so that TypeScript catches a misspelled name. A writer is a function that
 * turns a bead into text, such as LaTeX.
 *
 * You won't usually write this type. You get it from `defineWriter`, where it's
 * the type of the first argument of `write`. See {@link WriteSlot}.
 *
 * An ordinary slot can be given by name, such as `"numerator"`. A slot in a
 * repeating group, such as the cells of a matrix, needs a full
 * {@link SlotAddress}.
 *
 * @typeParam Layout The type of the bead type's layout.
 */
export type WritableSlot<Layout extends LayoutNode> =
  SlotAddressOf<Layout> | NameOfSlot<SlotAddressOf<Layout>>;

type NameOfSlot<Address> = Address extends { array: string }
  ? never
  : Address extends { slot: infer Name }
    ? Name
    : never;

/**
 * `FormatPieceContents` is what you provide to teach a text format, such as
 * LaTeX, one kind of notation: how to read it from text, how to write it as
 * text, or both. You return it from the function you give to the format's
 * `definePiece`, such as `defineLatexPiece`.
 *
 * Every field is optional. With only `writers`, the format can write the
 * notation but doesn't understand it in text. With only `parselets`, it's the
 * other way around.
 *
 * @typeParam Token The type of the format's tokens, which are the units its
 *   text is split into.
 * @typeParam Written What the format's writers return, such as a string.
 * @typeParam SlotOptions What a writer can pass along about a slot. Many
 *   formats don't use it.
 *
 * @example
 * ```ts
 * import {
 *   defineLatexPiece,
 *   isCommand,
 *   latex,
 *   defaultLatex,
 *   parseArgument,
 * } from "@bamboo-math/latex";
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import { bead, defineBeadType, row, slot } from "@bamboo-math/strands";
 *
 * const overline = defineBeadType({
 *   name: "overline",
 *   layout: row(slot("body")),
 * });
 *
 * const overlineLatex = defineLatexPiece("overline", () => ({
 *   // Turns \overline{x} into a bead.
 *   parselets: [
 *     defineLeafParselet({
 *       parse(reader) {
 *         if (!reader.consume(isCommand("overline"))) return undefined;
 *         const body = parseArgument(reader);
 *         return body && [bead(overline, {}, { body })];
 *       },
 *     }),
 *   ],
 *   // Turns the bead into \overline{x}.
 *   writers: {
 *     overline: (_bead, write) => ["\\overline{", write("body"), "}"],
 *   },
 * }));
 *
 * const format = latex([defaultLatex(), overlineLatex()]);
 * ```
 */
export interface FormatPieceContents<
  Token extends FormatToken,
  Written,
  SlotOptions = unknown,
> {
  /**
   * The rules that turn text into beads. Each one is called a parselet, and
   * recognizes one pattern in the text, such as `\frac` and its two arguments.
   * Make them with functions from `@bamboo-math/parse`, such as
   * `defineLeafParselet`.
   *
   * Rules are tried in the order you list them, after those of any piece added
   * later. Add `fallback: true` to one that should be tried only after every
   * other rule in the format.
   */
  parselets?: readonly WithFallback<
    Parselet<Token, Strand, FormatReadContext>
  >[];
  /**
   * Words made of ordinary letters that your rules look for, such as `sqrt` in
   * plain text, each with where to recognize it. The format needs the list to
   * tell a word from a run of single letters.
   *
   * Leave it out for a format whose words are already marked, such as LaTeX,
   * where commands start with a backslash.
   */
  words?: Readonly<Record<string, FormatWordPlace>>;
  /**
   * The functions that turn beads into text. Each key is the name of a bead
   * type, such as `fraction`, and its function writes the beads of that type.
   */
  writers?: Readonly<Record<string, FormatWriter<Written, SlotOptions>>>;
}

/**
 * A `FormatPiece` teaches a text format one kind of notation, such as how
 * fractions are read and written in LaTeX. A format is built from a list of
 * these, as in `latex([defaultLatex(), myPiece()])`. A math input also accepts
 * them from plugins, for copying and pasting.
 *
 * You don't write the object by hand. Make a new piece with the format's own
 * function, such as `defineLatexPiece`, or with
 * {@link FormatFactory.definePiece} for a format you created.
 *
 * A piece can also be a preset, such as `defaultLatex()`, which only bundles
 * other pieces. You'd make one with `defineLatexPreset` or
 * {@link FormatFactory.definePreset}.
 *
 * Without type arguments, `FormatPiece` means a piece of any format, which
 * suits a list that mixes them.
 *
 * @typeParam FormatName The name of the format it's for, such as `"latex"`.
 * @typeParam Name The piece's own name.
 * @typeParam Token The type of the format's tokens, which are the units its
 *   text is split into.
 * @typeParam Written What the format's writers return, such as a string.
 * @typeParam SlotOptions What a writer can pass along about a slot.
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
  /**
   * The piece's name, such as `"fractions"`. Two pieces in one format can't
   * share a name.
   */
  readonly name: Name;
  /** The name of the format that the piece is for, such as `"latex"`. */
  readonly format: FormatName;
  /**
   * The pieces that a preset bundles, in order. A piece that isn't a preset
   * doesn't have this.
   */
  readonly pieces?: readonly FormatPiece<
    FormatName,
    string,
    Token,
    Written,
    SlotOptions
  >[];
}

/**
 * A `FormatPieceFactory` is a function that you call to get a
 * {@link FormatPiece}, which teaches a text format one kind of notation.
 * `fractionsLatex` is one: you put `fractionsLatex()` in a list of LaTeX
 * pieces.
 *
 * You get one from a format's `definePiece` or `definePreset`, such as
 * `defineLatexPiece`. You'd only write the type to describe a function like
 * that in your own code.
 *
 * It takes at most one argument, an object with the piece's options. Its `name`
 * is the name of the piece, which is how a preset matches options to its
 * pieces.
 *
 * @typeParam FormatName The name of the format the piece is for, such as
 *   `"latex"`.
 * @typeParam Name The piece's name.
 * @typeParam Options The type of the options object, or `undefined` if there
 *   are no options.
 * @typeParam Token The type of the format's tokens, which are the units its
 *   text is split into.
 * @typeParam Written What the format's writers return, such as a string.
 * @typeParam SlotOptions What a writer can pass along about a slot.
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
 * `FormatReadResult` is what you get from turning text, such as LaTeX, into
 * typed math with a {@link Format}'s `read`. Check `result` first: it's the
 * math, or `undefined` if some of the text couldn't be understood. In that
 * case, `issues` says what went wrong and where.
 *
 * Every `range` in here counts characters of your text, so
 * `text.slice(range.start, range.end)` gives the part it's about.
 *
 * @example
 * ```ts
 * import { latex } from "@bamboo-math/latex";
 *
 * const text = "2+\\foo";
 * const { result, issues } = latex().read(text);
 *
 * if (result === undefined) {
 *   issues.map(({ range }) => text.slice(range.start, range.end)); // → ["\\foo"]
 * }
 * ```
 */
export interface FormatReadResult {
  /**
   * The typed math, as a {@link Strand}. If there are any issues, it's
   * `undefined`, unless you passed `recover: true`. Then it's as much of the
   * math as could be understood. Empty text counts as an issue.
   */
  readonly result: Strand | undefined;
  /**
   * Everything that kept the text from being understood, in order. It's empty
   * if all went well.
   */
  readonly issues: readonly Issue[];
  /**
   * If the text as a whole couldn't be understood, these are the parts that
   * could, in order. For most uses, `recover: true` is easier, since it puts
   * the parts together for you.
   */
  readonly fragments: readonly Fragment<Strand>[];
  /**
   * Which part of the text each piece of math came from. Use it to highlight
   * matching parts, for example. If you passed `recover: true` and there were
   * problems, it describes the recovered math.
   */
  readonly sourceMap: readonly SourceMapEntry<Strand>[];
}

/**
 * `RecoveringReadOptions` are the options for a {@link Format}'s `read` when
 * `recover` is on, which means that you always get some math back, even if part
 * of the text can't be understood.
 *
 * You don't usually need to name this type. It's how TypeScript knows that
 * `read(text, { recover: true })` never gives an `undefined` result.
 */
export interface RecoveringReadOptions extends FormatReadOptions {
  /**
   * Always `true`, which asks for as much math as possible from text that has
   * problems. Each part that can't be understood becomes an {@link unread}
   * bead.
   */
  readonly recover: true;
}

/**
 * `RecoveredReadResult` is what you get from a {@link Format}'s `read` when you
 * pass `recover: true`. It's the same as {@link FormatReadResult}, except that
 * `result` is always there, even if part of the text couldn't be understood.
 *
 * Check `issues` to find out whether there were any problems.
 */
export interface RecoveredReadResult extends FormatReadResult {
  /**
   * The typed math, as a {@link Strand}. Text that couldn't be understood is
   * kept in {@link unread} beads. It's empty if the text was empty.
   */
  readonly result: Strand;
}

/**
 * A `FormatWriteIssue` tells you about a bead that a text format, such as
 * LaTeX, didn't know how to write. A bead is one item of typed math, such as a
 * fraction. You get a list of these in the `issues` of a
 * {@link FormatWriteResult}.
 *
 * It usually means that the math uses a kind of bead someone added, and the
 * format hasn't been taught about it. To fix that, add a
 * {@link FormatPiece | format piece} that has a writer for it.
 */
export interface FormatWriteIssue {
  /**
   * Always `"unwritten"`. The format has no writer for this kind of bead, or
   * it's an {@link unread} bead that holds text from another format.
   */
  readonly kind: "unwritten";
  /** What kind of bead it is, such as `"matrix"`. */
  readonly beadType: string;
  /**
   * How to get to the strand the bead is in, starting from the math you passed
   * to `write`. Follow it with {@link strandAt}. It's empty if the bead isn't
   * inside another one.
   */
  readonly path: readonly PathStep[];
  /** The bead's index in that strand. */
  readonly index: number;
}

/**
 * `FormatWriteResult` is what you get from turning typed math into text, such
 * as LaTeX, with a {@link Format}'s `write`. The text is in `result`, and
 * there's always some. Check `issues` if you need to know that nothing was left
 * out or simplified.
 */
export interface FormatWriteResult {
  /**
   * The text. For a kind of bead that the format doesn't know, it has only the
   * math inside the bead. An {@link unread} bead from another format is left
   * out.
   */
  readonly result: string;
  /**
   * The beads that the format didn't know how to write. It's empty when all of
   * them were written.
   */
  readonly issues: readonly FormatWriteIssue[];
}

/**
 * A `FormatSpelling` is a second way to write out a text format, using
 * different characters for the same thing. Nemeth braille is the main example:
 * Bamboo writes it with Unicode braille characters, and some software needs the
 * older Braille ASCII instead.
 *
 * You find it at a {@link Format}'s `otherSpelling`. If you're creating a
 * format with {@link defineFormat}, you can provide one there. A math input
 * that edits a format as text then offers to copy in this spelling.
 */
export interface FormatSpelling {
  /** The name that users see, such as `"Braille ASCII"`. */
  readonly name: string;
  /**
   * Converts text of the format to this spelling. The format's `read` must also
   * understand the converted text.
   *
   * @param text Text in the format's usual spelling.
   */
  spell(text: string): string;
}

/**
 * A `Format` converts typed math to and from text, such as LaTeX. Use one to
 * save math as LaTeX, to load LaTeX into a math input, or to copy math as plain
 * text.
 *
 * Get one from a function such as `latex()` in `@bamboo-math/latex`,
 * `plainText()` in `@bamboo-math/plain-text`, or `nemeth()` in
 * `@bamboo-math/braille` for braille. To support another language, create your
 * own with {@link defineFormat}.
 *
 * A format works with a {@link Strand}, which is math as it was typed. It
 * doesn't work out what the math means. To go from LaTeX to something you can
 * calculate with, pass the result of `read` to {@link parseStructs}.
 *
 * @example
 * ```ts
 * import { latex } from "@bamboo-math/latex";
 *
 * const format = latex();
 *
 * const { result } = format.read("\\frac{1}{2}+x");
 * if (result) {
 *   format.write(result).result; // → "\\frac{1}{2}+x"
 * }
 * ```
 */
export interface Format {
  /** The format's name, such as `"latex"`. */
  readonly name: string;
  /**
   * The names of the kinds of bead that the format can write, such as
   * `"fraction"`.
   */
  readonly beadTypes: readonly string[];
  /**
   * Converts text to the format's usual characters, for a format that accepts
   * more than one set. Nemeth, for example, turns Braille ASCII into Unicode
   * braille. Most formats have only one way to spell things, and return the
   * text unchanged.
   *
   * The meaning stays the same, and so does the position of every character.
   * That makes it safe to use on text while someone is typing it, without
   * moving the cursor.
   *
   * @param text Text in any spelling that the format accepts.
   */
  respell(text: string): string;
  /**
   * A second spelling that you can offer when copying, for software that can't
   * handle the usual one. Most formats don't have this.
   */
  readonly otherSpelling?: FormatSpelling;
  /**
   * Turns text into typed math. If part of the text can't be understood, it
   * doesn't throw. The result is `undefined` instead, and `issues` says what
   * went wrong.
   *
   * Pass `recover: true` to always get a result, with anything that couldn't be
   * understood kept as text inside it.
   *
   * @param text The text, such as `"\\frac{1}{2}"` for LaTeX.
   * @param options Settings for reading, such as names like `sin` to look for,
   *   and whether to recover from problems.
   */
  read(text: string, options: RecoveringReadOptions): RecoveredReadResult;
  /**
   * Without `recover: true`, the result is `undefined` when part of the text
   * can't be understood.
   *
   * @param text The text to turn into math.
   * @param options Settings for reading, such as names like `sin` to look for.
   */
  read(text: string, options?: FormatReadOptions): FormatReadResult;
  /**
   * Turns typed math into text. It always gives you some text, and lists any
   * bead it didn't know how to write in `issues`. For those, the text has only
   * the math inside the bead.
   *
   * An {@link unread} bead, which holds text that couldn't be understood
   * earlier, is written back exactly by the format it came from. Other formats
   * leave it out and list it in `issues`.
   *
   * @param strand The math to write. It can be unfinished.
   * @param options Names of more than one letter, such as `sin`, to look for in
   *   the math.
   */
  write(strand: Strand, options?: FormatOptions): FormatWriteResult;
  /**
   * Makes a new format that understands more notation. The original doesn't
   * change.
   *
   * New pieces win over the ones already there, and one with the same name as
   * an existing piece replaces it. Pieces for other formats are ignored, so you
   * can give the same mixed list to several formats.
   *
   * @param pieces The pieces to add, each of which teaches a format one kind of
   *   notation. See {@link FormatPiece}.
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
   * Splits text into tokens, which are the units your parsing rules work with,
   * such as a LaTeX command. You can leave out text that doesn't matter, such
   * as whitespace. Ranges in the result then don't start or end on it.
   */
  tokenize(text: string, context: FormatTokenizeContext): readonly Token[];
  /**
   * Combines what the writers returned for the beads of one strand, in order.
   * This is where to handle anything that depends on a bead's neighbors, such
   * as parentheses that keep it apart from them, or letters that together spell
   * `sin`. The list can be empty.
   */
  join(
    beads: readonly WrittenBead<Written>[],
    context: FormatJoinContext<SlotOptions>,
  ): Written;
  /**
   * Writes a bead that no piece has a writer for. It receives what's in each of
   * the bead's slots, already written. Keep the parts together, such as in
   * parentheses, if neighbors could otherwise change what they mean.
   */
  contents(slots: readonly Written[], bead: Bead): Written;
  /**
   * Writes text that the format couldn't understand when it read it, from an
   * {@link unread} bead. Return the text exactly as it is, in the form that
   * your writers use.
   */
  unread(text: string): Written;
  /** Turns the final result of `join` into a string. */
  text(written: Written): string;
  /**
   * Converts text to the format's usual characters, for a format that accepts
   * more than one set. The result must mean the same and be just as long, with
   * every character in its place. Leave it out if there's only one way to spell
   * things.
   */
  respell?(text: string): string;
  /**
   * A second spelling that users can copy the text in, if the format has one,
   * such as Braille ASCII for Nemeth braille.
   */
  otherSpelling?: FormatSpelling;
}

/**
 * A `FormatFactory` is what you get from {@link defineFormat} when you create
 * your own text format. It's a function: call it with a list of pieces to get a
 * {@link Format}, which converts typed math to and from text. Each piece
 * teaches the format one kind of notation, such as fractions.
 *
 * The order of the list matters: when two pieces handle the same text or the
 * same kind of bead, the later one wins. Calling it throws an error if two
 * pieces have the same name or if one was made for another format.
 *
 * It also has three functions for making those pieces: `definePiece`,
 * `definePreset` and `defineWriter`. If other people will use your format,
 * export these too, so that they can add their own notation. `defineLatexPiece`
 * in `@bamboo-math/latex` is one of these.
 *
 * @typeParam FormatName The format's name, as a literal type such as `"latex"`.
 * @typeParam Token The type of the format's tokens, which are the units its
 *   text is split into.
 * @typeParam Written What the format's writers return, such as a string.
 * @typeParam SlotOptions What a writer can pass along about a slot. See
 *   {@link defineFormat}.
 */
export interface FormatFactory<
  FormatName extends string,
  Token extends FormatToken,
  Written,
  SlotOptions = unknown,
> {
  /**
   * Makes a {@link Format} from a list of pieces. The order matters: when two
   * pieces handle the same text or the same kind of bead, the later one wins. A
   * preset counts as the pieces it bundles.
   *
   * @param pieces The notation that the format should understand.
   *
   * @throws {Error} If two pieces have the same name, including presets and the
   *   pieces inside them, or if a piece was made for another format.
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
   * Creates a piece, which teaches the format one kind of notation. You get
   * back a function, and call it to get the piece itself, even when there are
   * no options: `format([fractions()])`.
   *
   * @param name A name for the piece, such as `"fractions"`. It must differ
   *   from the names of the other pieces in a format.
   * @param makeFn A function that returns what the piece adds: its parsing
   *   rules, its writers, or both. It receives the options that the piece was
   *   called with, or `undefined`.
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
   * Creates a preset, which bundles several pieces so that people can add them
   * all at once. You get back a function whose options have one key for each
   * piece. `false` leaves that piece out, `true` includes it, and an object is
   * passed to the piece as its options.
   *
   * @param name A name for the preset. It must differ from the names of the
   *   other pieces in a format.
   * @param factories The functions that make the pieces, in order. List them
   *   without calling them: `[fractions, roots]`. Later pieces win over earlier
   *   ones.
   * @param defaults Options to use for the pieces that the caller doesn't
   *   mention, such as `{ roots: false }` to leave one out unless it's asked
   *   for.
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
   * Creates a writer, which is a function that turns one kind of bead into
   * text. It returns the function you give it. The benefit is type checking:
   * TypeScript knows the bead's properties and slots, so a misspelled slot is
   * an error.
   *
   * @param type The kind of bead that the writer is for, such as
   *   {@link fraction}.
   * @param writer The function. It receives the bead, and a `write` function
   *   that gives you the text of one of its slots. See {@link FormatWriter}.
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
 * Creates a new text format, so that typed math can be converted to and from a
 * language that Bamboo doesn't support, such as Typst. LaTeX, plain text, and
 * Nemeth and UEB braille are already available in their own packages. To add
 * notation to one of those, use its own function instead, such as
 * `defineLatexPiece`.
 *
 * A format has two parts. The `definition` you pass here has what all its
 * notation shares. You then use the result to define pieces, each of which
 * teaches the format one kind of notation, such as fractions. Call the result
 * with a list of pieces to get a {@link Format} with `read` and `write`.
 *
 * When the format turns text into math:
 *
 * 1. Your `tokenize` function splits the text into tokens, such as commands and
 *    characters. It can skip text that doesn't matter, such as spaces. See
 *    {@link FormatToken} and {@link FormatTokenizeContext}.
 * 2. The parsing rules in your pieces, called parselets, turn the tokens into
 *    beads. Beads are the items that typed math is made of.
 *
 * When it turns math into text:
 *
 * 1. The writers in your pieces each turn one kind of bead into text.
 * 2. Your `join` function combines the text of beads that sit side by side, and
 *    adds anything that depends on neighbors, such as parentheses. It receives
 *    a list of {@link WrittenBead}s and a {@link FormatJoinContext}.
 * 3. Your `text` function turns the final result into a string.
 *
 * Two more functions cover the exceptions. `contents` writes a bead that no
 * piece has a writer for. It receives the contents of the bead's slots, already
 * written, and should keep them together, such as in parentheses. `unread`
 * writes back text that the format couldn't understand earlier, exactly as it
 * was.
 *
 * Writers can return plain strings, as in the example. If `join` needs to know
 * more, such as whether a piece of text needs parentheses, they can return
 * objects instead, and `text` gets the string out at the end.
 *
 * @param name A name for the format, such as `"typst"`.
 * @param definition The functions that all the format's notation shares:
 *   `tokenize`, `join`, `contents`, `unread` and `text`. A format with more
 *   than one set of characters, as braille has, can also give `respell` and
 *   `otherSpelling`, which do what they do on a {@link Format}.
 * @returns A function that makes the format from a list of pieces. It also has
 *   `definePiece`, `definePreset` and `defineWriter`, for making the pieces.
 *
 * @typeParam FormatName The format's name, as a literal type.
 * @typeParam Token What `tokenize` returns a list of: your own type of token,
 *   with at least a `start` and an `end`.
 * @typeParam Written What your writers return and `join` combines: a string, or
 *   an object that holds more.
 * @typeParam SlotOptions What a writer can tell `join` about a slot it writes,
 *   as the second argument of `write`. `join` receives it as `context.slot`.
 *   Leave it out if you don't need it.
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
