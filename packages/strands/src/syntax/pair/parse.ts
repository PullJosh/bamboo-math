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
 * A pair of brackets as it's written, passed to the
 * functions of a {@link PairParseletOptions}.
 */
export interface WrittenPair {
  /** The character that opens the pair. */
  readonly open: string;
  /** The character that closes it. */
  readonly close: string;
  /**
   * Returns `result` after recording that these
   * brackets are written around it and aren't part of what it means, as
   * parentheses are in `(a+b)`. Without it, the brackets are part of the
   * result, as bars are of an absolute value.
   */
  around(result: Node): Node;
  /**
   * Declines with an issue covering the pair, and
   * returns `undefined`, for a pair that can't mean anything.
   */
  decline(kind: IssueKind): undefined;
}

/** Options for {@link definePairParselet}. */
export interface PairParseletOptions {
  /** The character that opens a pair, or each one that can. */
  open: string | readonly string[];
  /** The character that closes a pair, or each one that can. */
  close: string | readonly string[];
  /**
   * Whether these two characters can be a pair.
   * By default any `open` pairs with any `close`, as in `[0, 1)`. One that
   * doesn't pair is reported as an `unmatchedBracket`.
   */
  matches?(open: string, close: string): boolean;
  /**
   * What the pair means around `inner`, what's
   * between the brackets. A comma list is a tuple whose style's `brackets` is
   * `"none"`. Return `undefined` to decline. The brackets are still a pair.
   */
  build(inner: Node, pair: WrittenPair): Node | undefined;
  /**
   * What the pair means with nothing in it. By
   * default that's an `empty` issue.
   */
  empty?(pair: WrittenPair): Node | undefined;
}

/**
 * Makes a parselet for a pair of brackets and what's
 * between them.
 *
 * It takes care of what brackets need whatever they mean: finding the
 * partner, reporting a bracket without one, and reporting the two as a pair,
 * so that an input stretches them to what's between them and shows which go
 * together. They're a pair as soon as both are written, even when what's
 * between them doesn't parse yet, as in `(1+)`, or `build` declines it.
 *
 * It's for brackets whose opening and closing characters differ. A character
 * that does both, such as `|`, needs a parselet of its own that says which
 * each one is, and reports pairs with the reader's `givePair`.
 *
 * @example
 * ```ts
 * import { apply } from "@bamboo-math/structs";
 * import { definePairParselet } from "@bamboo-math/strands";
 *
 * // ⌊x⌋ is the floor of x.
 * const floorParselet = definePairParselet({
 *   open: "⌊",
 *   close: "⌋",
 *   build: (inner) => apply("floor", [inner]),
 * });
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
