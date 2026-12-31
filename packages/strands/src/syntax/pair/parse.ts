import {
  defineLeafParselet,
  type IssueKind,
  type Reader,
} from "@bamboo-math/parse";
import type { Context, Node } from "@bamboo-math/structs";
import type { Bead } from "../../strand.js";
import {
  charOf,
  declineUnclosed,
  isChar,
  type StructsParselet,
} from "../shared.js";

/**
 * Describes the brackets someone typed, for the functions that decide what
 * those brackets mean. You receive one in `build` and `empty` when you define
 * your own brackets with {@link definePairParselet}.
 */
export interface WrittenPair {
  /** The opening character that was typed, such as `"["`. */
  readonly open: string;
  /** The closing character that was typed, such as `")"`. */
  readonly close: string;
  /**
   * Marks the brackets as only grouping `result`, as the parentheses do in
   * `(a+b)`. Return what it returns from `build`.
   *
   * It keeps the brackets separate in the parse result: `(a+b)` has the range
   * of the whole thing, and an `inner` range for what's inside. Don't call it
   * when the brackets are part of the meaning, as they are in `|x|` or `⌊x⌋`.
   *
   * @param result What the math in the brackets means. It's returned
   *   unchanged.
   */
  around(result: Node): Node;
  /**
   * Reports a problem with the brackets, for when they can't mean anything.
   * Return what it returns, as in `return pair.decline("empty")`. The issue
   * covers everything from the opening bracket to the closing one.
   *
   * @param kind What kind of problem it is, such as `"empty"`. It can also be
   *   a kind of your own.
   */
  decline(kind: IssueKind): undefined;
}

/**
 * Describes a kind of bracket: which characters open and close it, and what it
 * means. Pass it to {@link definePairParselet}.
 */
export interface PairParseletOptions {
  /** The opening character, such as `"⌊"`, or a list of them. */
  open: string | readonly string[];
  /** The closing character, such as `"⌋"`, or a list of them. */
  close: string | readonly string[];
  /**
   * Decides whether an opening and a closing character can go together. You
   * only need it when you list several characters. By default any of them can,
   * so `[0, 1)` is allowed. If they can't, an `unmatchedBracket` issue is
   * reported.
   *
   * @param open The opening character that was typed.
   * @param close The closing character that was typed.
   */
  matches?(open: string, close: string): boolean;
  /**
   * Decides what the brackets mean, given what's inside them. For floor
   * brackets, that's the floor of `inner`. Return `undefined` if they don't
   * mean anything, or call `pair.decline` to report why.
   *
   * @param inner What the math between the brackets means. A list such as
   *   `a, b` is a tuple whose `style.brackets` is `"none"`.
   * @param pair The brackets that were typed, and ways to handle them.
   */
  build(inner: Node, pair: WrittenPair): Node | undefined;
  /**
   * Decides what the brackets mean with nothing in them, as `{}` means the
   * empty set. By default, that's reported as an `empty` issue.
   *
   * @param pair The brackets that were typed, and ways to handle them.
   */
  empty?(pair: WrittenPair): Node | undefined;
}

/**
 * Adds a new kind of bracket to the parser, such as `⌊x⌋` for rounding down.
 * You say which characters open and close it and what it means. Standard
 * brackets such as `()`, `[]` and `{}` already work with
 * {@link defaultGrammar}.
 *
 * It returns a parselet, which is one parsing rule. Put it in a grammar with
 * {@link defineGrammarPiece}, as in the example.
 *
 * The rest is handled for you. It finds the closing bracket and reports an
 * issue if there isn't one. It also lists the two brackets in the parse
 * result's `pairs`, so a math input can stretch them to fit and show that they
 * match. That works even while the math between them is incomplete, as in
 * `⌊1+⌋`.
 *
 * The opening and closing characters must be different. For a character that
 * does both, such as `|`, write a parselet of your own that decides which is
 * which, and call the reader's `givePair` to report each pair.
 *
 * @param options The characters, and what they mean.
 * @returns A parselet to put in a grammar piece's `parselets`.
 *
 * @example
 * ```ts
 * import { apply } from "@bamboo-math/structs";
 * import {
 *   defaultGrammar,
 *   defineGrammarPiece,
 *   definePairParselet,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 *
 * // ⌊x⌋ is the floor of x.
 * const floorParselet = definePairParselet({
 *   open: "⌊",
 *   close: "⌋",
 *   build: (inner) => apply("floor", [inner]),
 * });
 *
 * const floorGrammar = defineGrammarPiece("floor", () => ({
 *   parselets: [floorParselet],
 * }));
 *
 * const grammar = resolveGrammar([defaultGrammar(), floorGrammar()]);
 * ```
 */
export function definePairParselet({
  open,
  close,
  matches,
  build,
  empty = (pair) => pair.decline("empty"),
}: PairParseletOptions): StructsParselet {
  const opening = [open].flat();
  const closing = [close].flat();
  return defineLeafParselet({
    parse(reader) {
      if (reader.consume(isChar(...opening)) === undefined) return undefined;
      const start = reader.gap;
      const read = readPair(reader, {
        closes: isChar(...closing),
        matches,
      });
      if (read === undefined) return undefined;
      const pair: WrittenPair = {
        open: read.open,
        close: read.close,
        around(result) {
          reader.giveRange(result, {
            inner: { start, end: reader.gap - 1 },
          });
          return result;
        },
        decline: (kind) => reader.decline(kind),
      };
      return read.inner === undefined ? empty(pair) : build(read.inner, pair);
    },
  });
}

/** How {@link readPair} reads a pair. */
interface ReadPairOptions {
  /** Whether a bead closes the pair. */
  closes: (bead: Bead) => boolean;
  /** Whether these two characters can be a pair. */
  matches?: (open: string, close: string) => boolean;
  /** Whether there can be nothing in the pair. True by default. */
  canBeEmpty?: boolean;
  /**
   * Whether the next bead, one that `closes`, closes this pair and not
   * another, asked only where what's before it doesn't parse.
   */
  closesHere?: () => boolean;
  /** Calls `run` with whatever has to be set for what's between them. */
  inside?: <Returned>(run: () => Returned) => Returned;
}

/**
 * Reads the rest of a pair of brackets whose opening bead the reader has just
 * consumed, and reports the pair. Returns the brackets and what's between
 * them, with no `inner` when nothing is, or declines when that doesn't parse
 * or there's no closing bracket.
 */
export function readPair(
  reader: Reader<Bead, Node, Context>,
  {
    closes,
    matches = () => true,
    canBeEmpty = true,
    closesHere = () => true,
    inside = (run) => run(),
  }: ReadPairOptions,
): { open: string; close: string; inner: Node | undefined } | undefined {
  const start = reader.gap;
  const open = charOf(reader.peek(-1))!;
  let closer = canBeEmpty ? reader.consume(closes) : undefined;
  let inner: Node | undefined;
  if (closer === undefined) {
    inner = inside(() => reader.parseRight());
    if (inner !== undefined) closer = reader.consume(closes);
  }
  if (closer !== undefined) {
    const close = charOf(closer)!;
    if (!matches(open, close)) return reader.decline("unmatchedBracket");
    reader.givePair(start - 1, reader.gap - 1);
    return { open, close, inner };
  }
  // The issue is as if nothing were looked for past where the parse stopped.
  if (inner === undefined) declineUnclosed(reader);
  else reader.decline("unmatchedBracket");
  const found = inside(() =>
    reader.skipTo((bead) => closes(bead) && closesHere()),
  );
  if (found && matches(open, charOf(reader.peek())!)) {
    reader.givePair(start - 1, reader.gap);
  }
  return undefined;
}
