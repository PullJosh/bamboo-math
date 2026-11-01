import type {
  InfixParselet,
  LeafParselet,
  Parselet,
  PostfixParselet,
} from "./parselet.js";
import type { Reader } from "./reader.js";

/**
 * The part of a source that a result was parsed from: the path of steps into
 * nested sources (empty for the source `parse` was given), and the gaps it
 * starts and ends at, from 0 (before the first item) to the source's length
 * (after the last).
 */
export interface SourceRange {
  readonly path: readonly unknown[];
  readonly start: number;
  readonly end: number;
}

/**
 * Something in a source that keeps it from parsing. Its kind is a string; the
 * core's own kinds are `empty` and `unexpected`.
 */
export interface Issue {
  readonly kind: string;
  readonly range: SourceRange;
}

/** A piece of a source that parsed even though the whole didn't. */
export interface Fragment<Result> {
  readonly result: Result;
  readonly range: SourceRange;
}

/** What `parse` returns. */
export interface ParseResult<Result> {
  /** The result, only when the whole source parsed, with no issues. */
  readonly result: Result | undefined;
  /** What kept the source from parsing: none when there's a result. */
  readonly issues: readonly Issue[];
  /** The pieces that parsed when the whole didn't: none when it did. */
  readonly fragments: readonly Fragment<Result>[];
  /**
   * The source range of any result the parse produced, looked up by identity,
   * or nothing for anything else. A parselet that returns a result it got
   * from elsewhere gives that result its own, wider range.
   */
  rangeOf(result: Result): SourceRange | undefined;
}

/**
 * Parses a source, a list of items, with the given parselets, passing
 * `context` to every one of them. The list's order is the order parselets are
 * tried in. Never throws for anything in the source; a parselet that throws
 * has a bug.
 */
export function parse<Item, Result, Context>(
  source: readonly Item[],
  parselets: readonly Parselet<Item, Result, Context>[],
  context: Context,
): ParseResult<Result> {
  type Leaf = LeafParselet<Item, Result, Context>;
  type Infix = InfixParselet<Item, Result, Context>;
  type Postfix = PostfixParselet<Item, Result, Context>;
  const leaves = parselets.filter((p): p is Leaf => p.kind === "leaf");
  /** Parselets that take a result on their left, in the order given. */
  const followers = parselets.filter(
    (p): p is Infix | Postfix => p.kind === "infix" || p.kind === "postfix",
  );

  // What's being read: `source`, or a source nested in it, and the steps into
  // it. Each nested source is read with its own position.
  let items = source;
  let path: readonly unknown[] = [];
  let position = 0;
  /** Each result with its range, in the order they were produced. */
  const recorded: [Result, SourceRange][] = [];

  /**
   * Runs one parselet and records the range of its result, from `from` to
   * where it stopped. If it declines, everything it consumed is put back, so
   * the next parselet starts where this one did.
   */
  function attempt(
    from: number,
    run: () => Result | undefined,
  ): Result | undefined {
    const start = position;
    const recordedBefore = recorded.length;
    const result = run();
    if (result === undefined) {
      position = start;
      recorded.length = recordedBefore;
    } else {
      recorded.push([result, { path, start: from, end: position }]);
    }
    return result;
  }

  /**
   * Parses an operand followed by every infix or postfix parselet that binds
   * tighter than `limit` (or as tightly, if `takeTies`).
   */
  function parseExpression(
    limit: number,
    takeTies: boolean,
  ): Result | undefined {
    const from = position;
    let left: Result | undefined;
    for (const leaf of leaves) {
      left = attempt(from, () => leaf.parse(readerFor(leaf)));
      if (left !== undefined) break;
    }
    if (left === undefined) return undefined;

    extend: for (;;) {
      for (const follower of followers) {
        const power = follower.bindingPower;
        if (power < limit || (power === limit && !takeTies)) continue;
        const operand: Result = left;
        const result = attempt(from, () =>
          follower.parse(readerFor(follower), operand),
        );
        if (result !== undefined) {
          left = result;
          continue extend;
        }
      }
      return left;
    }
  }

  function readerFor(
    parselet: Leaf | Infix | Postfix,
  ): Reader<Item, Result, Context> {
    const own = parselet.kind === "leaf" ? -Infinity : parselet.bindingPower;
    const rightAssociative =
      parselet.kind === "infix" && parselet.associativity === "right";
    return {
      context,
      peek: (offset = 0) => items[position + offset],
      consume(test) {
        if (position >= items.length) return undefined;
        const item = items[position]!;
        if (test && !test(item)) return undefined;
        position++;
        return item;
      },
      get gap() {
        return position;
      },
      parseChild(child, step) {
        const outer = { items, path, position };
        items = child;
        path = [...path, step];
        position = 0;
        const result = parseExpression(-Infinity, false);
        const whole = position === child.length;
        ({ items, path, position } = outer);
        return whole ? result : undefined;
      },
      parseRight(options = {}) {
        const limit = options.bindingPower ?? own;
        return parseExpression(limit, rightAssociative && limit === own);
      },
    };
  }

  const parsed = parseExpression(-Infinity, false);
  const ranges = new Map(recorded);
  const rangeOf = (result: Result) => ranges.get(result);
  if (parsed !== undefined && position === source.length) {
    return { result: parsed, issues: [], fragments: [], rangeOf };
  }
  // Stuck: on nothing at all, or on the item after what parsed.
  // TODO(#155): skip the item and continue, starting a new fragment.
  const issue: Issue =
    source.length === 0
      ? { kind: "empty", range: { path: [], start: 0, end: 0 } }
      : {
          kind: "unexpected",
          range: { path: [], start: position, end: position + 1 },
        };
  const fragments =
    parsed === undefined ? [] : [{ result: parsed, range: rangeOf(parsed)! }];
  return { result: undefined, issues: [issue], fragments, rangeOf };
}
