import type {
  InfixParselet,
  JuxtapositionParselet,
  LeafParselet,
  Parselet,
  PostfixParselet,
  PrefixParselet,
} from "./parselet.js";
import type { IssueKind, Reader } from "./reader.js";
import type { Scope } from "./scope.js";

/**
 * AI-GENERATED DESCRIPTION: The part of a source that a result was parsed
 * from, given as the gaps between items it starts and ends at.
 *
 * Gaps count from 0, before the first item, to the source's length, after the
 * last, so `{ start: 1, end: 3 }` covers the second and third items. A range
 * in a nested source, such as a slot of a bead, has a `path` that leads to it.
 */
export interface SourceRange {
  /**
   * AI-GENERATED DESCRIPTION: The steps from the source given to
   * {@link parse} into the nested source this range is in, outermost first.
   * Empty for a range in the source given to `parse`. Each step is whatever
   * the parselet that parsed the nested source passed to
   * {@link Reader.parseChild}.
   */
  readonly path: readonly unknown[];
  /** AI-GENERATED DESCRIPTION: The gap the range starts at. */
  readonly start: number;
  /**
   * AI-GENERATED DESCRIPTION: The gap the range ends at. Equal to `start`
   * for an empty range, such as the one an `empty` issue has.
   */
  readonly end: number;
}

/**
 * AI-GENERATED DESCRIPTION: Something in a source that keeps it from parsing,
 * such as an empty slot or an unmatched bracket.
 */
export interface Issue {
  /**
   * AI-GENERATED DESCRIPTION: What's wrong: one of the built-in kinds listed
   * under {@link IssueKind}, or a kind a parselet declined with.
   */
  readonly kind: IssueKind;
  /** AI-GENERATED DESCRIPTION: The part of the source the issue is about. */
  readonly range: SourceRange;
}

/**
 * AI-GENERATED DESCRIPTION: A piece of a source that parsed even though the
 * whole source didn't. An app can use fragments to show or check the parts of
 * an unfinished expression that already make sense.
 */
export interface Fragment<Result> {
  /** AI-GENERATED DESCRIPTION: What the piece parsed to. */
  readonly result: Result;
  /**
   * AI-GENERATED DESCRIPTION: Where the piece is. Always in the source given
   * to {@link parse}, never in a nested one, so its `path` is empty.
   */
  readonly range: SourceRange;
}

/**
 * AI-GENERATED DESCRIPTION: One entry in a parse's source map: a result and
 * the range of the source it came from, with an entry for each result parsed
 * inside it.
 *
 * Entries form a tree rather than a lookup keyed by result, so a result that
 * appears in two places, such as a shared constant, has an entry at each. The
 * parser core doesn't know what a result holds. To find the range of a node
 * inside a result, match the node's place in the result against the entries
 * in `parts`.
 *
 * Besides one entry per parselet result, there's an entry for each node a
 * parselet gave a range to with {@link Reader.giveRange}.
 */
export interface SourceMapEntry<Result> {
  /** AI-GENERATED DESCRIPTION: The result this entry is for. */
  readonly result: Result;
  /** AI-GENERATED DESCRIPTION: Where the result came from. */
  readonly range: SourceRange;
  /**
   * AI-GENERATED DESCRIPTION: The range inside the brackets the result is
   * written in, if its parselet gave one. With brackets around brackets, as in
   * `((x))`, it's the range inside the innermost pair.
   */
  readonly inner?: SourceRange;
  /**
   * AI-GENERATED DESCRIPTION: The entries recorded while the result was
   * parsed, in the order they were recorded. For an infix, postfix or
   * juxtaposition parselet, the entry for the result on its left comes first.
   */
  readonly parts: readonly SourceMapEntry<Result>[];
}

/**
 * AI-GENERATED DESCRIPTION: What {@link parse} returns. Either `result` is set
 * and `issues` and `fragments` are empty, or `result` is `undefined` and
 * there's at least one issue.
 */
export interface ParseResult<Result> {
  /**
   * AI-GENERATED DESCRIPTION: What the whole source parsed to, or `undefined`
   * if there are any issues.
   */
  readonly result: Result | undefined;
  /**
   * AI-GENERATED DESCRIPTION: Everything that kept the source from parsing,
   * in source order. Empty when there's a result.
   */
  readonly issues: readonly Issue[];
  /**
   * AI-GENERATED DESCRIPTION: The pieces of the source that parsed when the
   * whole didn't, in source order. Empty when there's a result.
   */
  readonly fragments: readonly Fragment<Result>[];
  /**
   * AI-GENERATED DESCRIPTION: Where every result came from. One top-level
   * entry for `result`, or one for each fragment, in the same order.
   */
  readonly sourceMap: readonly SourceMapEntry<Result>[];
}

/** A source map entry while the parse is still recording. */
interface Entry<Result> {
  result: Result;
  range: SourceRange;
  inner?: SourceRange;
  parts: Entry<Result>[];
}

/**
 * AI-GENERATED DESCRIPTION: Parses a source, a list of items such as beads or
 * characters, using the given parselets.
 *
 * Parselets are tried in the order given, and the first one that doesn't
 * decline wins. `context` is passed through untouched to every parselet as
 * {@link Reader.context}.
 *
 * `parse` doesn't throw because of what's in the source. When it gets stuck,
 * it records an issue, skips ahead and starts a new fragment, so one mistake
 * doesn't hide the rest of the source. It skips the item it's stuck on along
 * with any items a parselet starting there consumed before declining, such as
 * the rest of a name. The issue recorded is the one from the most deeply
 * nested parselet that declined there, or `unexpected` if no parselet gave
 * one. An issue whose range is inside one already recorded is dropped. An
 * empty source gives a single `empty` issue.
 *
 * @param source The items to parse.
 * @param parselets Every parselet the parse may use, in the order to try them.
 * @param context A value every parselet can read, such as the symbols in
 *   scope.
 * @throws Whatever a parselet throws. A parselet should decline instead of
 *   throwing, so this means the parselet has a bug.
 */
export function parse<Item, Result, Context>(
  source: readonly Item[],
  parselets: readonly Parselet<Item, Result, Context>[],
  context: Context,
): ParseResult<Result> {
  type Leaf = LeafParselet<Item, Result, Context>;
  type Prefix = PrefixParselet<Item, Result, Context>;
  type Infix = InfixParselet<Item, Result, Context>;
  type Postfix = PostfixParselet<Item, Result, Context>;
  type Juxtaposition = JuxtapositionParselet<Item, Result, Context>;
  /** Parselets that start an operand, in the order given. */
  const starters = parselets.filter(
    (p): p is Leaf | Prefix => p.kind === "leaf" || p.kind === "prefix",
  );
  /** Parselets that take a result on their left, in the order given. */
  const followers = parselets.filter(
    (p): p is Infix | Postfix | Juxtaposition =>
      p.kind !== "leaf" && p.kind !== "prefix",
  );

  // What's being read: `source`, or a source nested in it, and the steps into
  // it. Each nested source is read with its own position.
  let items = source;
  let path: readonly unknown[] = [];
  let position = 0;
  /**
   * The gap the source being read ends at for now: its length, or sooner
   * while a parselet parses an operand up to a gap.
   */
  let end = source.length;
  /**
   * The entries recorded so far for the parselet running now: the source
   * map itself, outside every parselet.
   */
  let parts: Entry<Result>[] = [];
  const sourceMap = parts;
  /** The entries for ranges parselets gave, rather than for their results. */
  const given = new Set<Entry<Result>>();
  /**
   * Whether the next operand starts juxtaposed after a complete one. Only the
   * parselets that try to start it see it; everything inside them doesn't.
   */
  let startsJuxtaposed = false;
  /**
   * The value of each scope a parselet has set for what's being parsed now.
   * Setting one makes a new map, so nothing outside that parse sees it.
   */
  let scopes: ReadonlyMap<Scope<unknown>, unknown> = new Map();
  /** How many parselets deep the one running now is. */
  let depth = 0;
  /**
   * Issues that may say why the parse is stuck, with how deep the parselet
   * that declined with each was. Once a parselet at some point succeeds, the
   * issues of those tried before it there no longer matter.
   */
  const candidates: { issue: Issue; depth: number }[] = [];
  /**
   * For each gap of `source` a parselet started at, how far that parselet, or
   * another that started there, took items itself, whether it then declined
   * or not. Where the parse gets stuck, it skips that far.
   */
  const reach = new Map<number, number>();

  /**
   * Runs one parselet and records an entry for its result, from `from` to
   * where it stopped, holding the entries recorded while it ran. For a
   * parselet that `takesLeft`, the left result's entry, the last one
   * recorded, moves into it. A range the parselet gave its own result
   * replaces the one recorded for it. If it declines, everything it consumed
   * is put back, so the next parselet starts where this one did, and
   * everything recorded while it ran is dropped.
   */
  function attempt(
    from: number,
    run: () => Result | undefined,
    takesLeft = false,
  ): Result | undefined {
    const start = position;
    const outer = parts;
    const own: Entry<Result>[] = [];
    parts = own;
    depth++;
    let result: Result | undefined;
    try {
      result = run();
    } finally {
      depth--;
      parts = outer;
    }
    if (result === undefined) {
      position = start;
      return undefined;
    }
    const left = takesLeft ? parts.pop() : undefined;
    const givenIndex = own.findIndex(
      (entry) => given.has(entry) && entry.result === result,
    );
    const entry: Entry<Result> =
      givenIndex === -1
        ? { result, range: { path, start: from, end: position }, parts: own }
        : own.splice(givenIndex, 1)[0]!;
    entry.parts = left === undefined ? own : [left, ...own];
    given.delete(entry);
    parts.push(entry);
    return result;
  }

  /**
   * Parses an operand followed by every infix, postfix or juxtaposition
   * parselet that binds tighter than `limit` (or as tightly, if `takeTies`).
   */
  function parseExpression(
    limit: number,
    takeTies: boolean,
  ): Result | undefined {
    const from = position;
    const juxtaposed = startsJuxtaposed;
    startsJuxtaposed = false;
    let left: Result | undefined;
    let tried = candidates.length;
    for (const starter of starters) {
      left = attempt(from, () =>
        starter.parse(readerFor(starter, from, juxtaposed)),
      );
      if (left !== undefined) break;
    }
    if (left === undefined) {
      if (!juxtaposed) proposeMissingLeft();
      return undefined;
    }
    candidates.length = tried;

    extend: for (;;) {
      tried = candidates.length;
      /** Binding powers whose juxtaposition parselets were tried this round. */
      const juxtaposedPowers = new Set<number>();
      for (const follower of followers) {
        const power = follower.bindingPower;
        if (power < limit || (power === limit && !takeTies)) continue;
        const operand: Result = left;
        let result: Result | undefined;
        if (follower.kind === "juxtaposition") {
          if (juxtaposedPowers.has(power)) continue;
          juxtaposedPowers.add(power);
          result = attempt(from, () => juxtapose(operand, power), true);
        } else {
          result = attempt(from, () => follow(follower, from, operand), true);
        }
        if (result !== undefined) {
          candidates.length = tried;
          left = result;
          continue extend;
        }
      }
      return left;
    }
  }

  /**
   * AI-GENERATED DESCRIPTION: Where no operand starts, proposes a
   * `missingOperand` issue for an operator with nothing on its left, as at the
   * `×` of `×3`, if an infix parselet's operator test takes the next item. It's
   * proposed at the depth of a parselet that would have consumed the operator
   * and declined, so a deeper issue still wins, and one from a starter that
   * took it ties.
   */
  function proposeMissingLeft(): void {
    const item = position < end ? items[position] : undefined;
    if (item === undefined) return;
    const isOperator = followers.some(
      (follower) =>
        follower.kind === "infix" && follower.operator?.(item) === true,
    );
    if (!isOperator) return;
    const range = { path, start: position, end: position + 1 };
    candidates.push({
      issue: { kind: "missingOperand", range },
      depth: depth + 1,
    });
  }

  /**
   * AI-GENERATED DESCRIPTION: Runs an infix or postfix parselet on `left`. An
   * infix parselet with an operator test gets the operator consumed for it
   * first, through its own reader, so its issues and how far it took items both
   * cover it.
   */
  function follow(
    follower: Infix | Postfix,
    from: number,
    left: Result,
  ): Result | undefined {
    const reader = readerFor(follower, from);
    if (follower.kind === "postfix" || follower.operator === undefined) {
      return follower.parse(reader, left);
    }
    const operator = reader.consume(follower.operator);
    if (operator === undefined) return undefined;
    return follower.parse(reader, left, operator);
  }

  /**
   * Parses the operand after `left` once, at `power`, and offers the two to
   * each juxtaposition parselet at that power, in order.
   */
  function juxtapose(left: Result, power: number): Result | undefined {
    startsJuxtaposed = true;
    const right = parseExpression(power, false);
    if (right === undefined) return undefined;
    for (const follower of followers) {
      if (follower.kind !== "juxtaposition") continue;
      if (follower.bindingPower !== power) continue;
      const result = follower.combine(left, right, context);
      if (result !== undefined) return result;
    }
    return undefined;
  }

  /**
   * The reader for a parselet starting now, whose result starts at gap
   * `from`: where it starts, or where its left result does.
   */
  function readerFor(
    parselet: Leaf | Prefix | Infix | Postfix,
    from: number,
    juxtaposed = false,
  ): Reader<Item, Result, Context> {
    const own = parselet.kind === "leaf" ? -Infinity : parselet.bindingPower;
    const rightAssociative =
      parselet.kind === "infix" && parselet.associativity === "right";
    const start = position;
    const ownPath = path;
    const ownDepth = depth;
    return {
      context,
      juxtaposed,
      peek: (offset = 0) =>
        position + offset < end ? items[position + offset] : undefined,
      consume(test?: (item: Item) => boolean): Item | undefined {
        if (position >= end) return undefined;
        const item = items[position]!;
        if (test && !test(item)) return undefined;
        position++;
        if (ownPath.length === 0 && position > (reach.get(start) ?? 0)) {
          reach.set(start, position);
        }
        return item;
      },
      get gap() {
        return position;
      },
      parseChild(child, step) {
        const outer = { items, path, position, end, scopes };
        items = child;
        path = [...path, step];
        position = 0;
        end = child.length;
        scopes = new Map(
          [...scopes].filter(([scope]) => scope.reachesNestedSources),
        );
        let result = parseExpression(-Infinity, false);
        if (position < child.length || child.length === 0) {
          // Stuck, or empty: the issue is the asking parselet's, so an issue
          // from a parselet inside the child is deeper and wins.
          const range =
            child.length === 0
              ? { path, start: 0, end: 0 }
              : { path, start: position, end: position + 1 };
          const kind = child.length === 0 ? "empty" : "unexpected";
          candidates.push({ issue: { kind, range }, depth });
          result = undefined;
        }
        ({ items, path, position, end, scopes } = outer);
        return result;
      },
      parseRight(options = {}) {
        const limit = options.bindingPower ?? own;
        startsJuxtaposed = options.juxtaposed ?? false;
        const outer = end;
        if (options.end !== undefined) end = Math.min(end, options.end);
        try {
          return parseExpression(limit, rightAssociative && limit === own);
        } finally {
          end = outer;
        }
      },
      giveRange(node, range = {}) {
        let inner: SourceRange | undefined = range.inner && {
          path: ownPath,
          ...range.inner,
        };
        if (inner !== undefined) inner = innermostInner(parts, inner);
        const entry: Entry<Result> = {
          result: node,
          range: {
            path: ownPath,
            start: range.start ?? from,
            end: range.end ?? position,
          },
          ...(inner && { inner }),
          parts: [],
        };
        given.add(entry);
        parts.push(entry);
      },
      decline(kind) {
        const range = { path: ownPath, start, end: position };
        candidates.push({ issue: { kind, range }, depth: ownDepth });
        return undefined;
      },
      scope<Value>(scope: Scope<Value>): Value {
        return scopes.has(scope) ? (scopes.get(scope) as Value) : scope.initial;
      },
      withScope(scope, value, parseInside) {
        const outer = scopes;
        scopes = new Map(scopes).set(scope, value);
        try {
          return parseInside();
        } finally {
          scopes = outer;
        }
      },
    };
  }

  /** The issue of the deepest parselet that declined with one, if any. */
  function innermost(): Issue | undefined {
    let found: (typeof candidates)[number] | undefined;
    for (const candidate of candidates) {
      if (!found || candidate.depth > found.depth) found = candidate;
    }
    return found?.issue;
  }

  const issues: Issue[] = [];
  const parsedPieces: Result[] = [];
  if (source.length === 0) {
    issues.push({ kind: "empty", range: { path: [], start: 0, end: 0 } });
  }
  // Parse a piece; if the parse is stuck before the end, record why, skip the
  // item it's stuck on and whatever a parselet that started there took
  // itself (all of a name such as `sin`, but not what a bracket parsed inside
  // it), and parse another piece after it.
  while (position < source.length) {
    const piece = parseExpression(-Infinity, false);
    if (piece !== undefined) parsedPieces.push(piece);
    if (position === source.length) break;
    const issue = innermost() ?? {
      kind: "unexpected",
      range: { path: [], start: position, end: position + 1 },
    };
    if (!issues.some((other) => covers(other, issue))) issues.push(issue);
    candidates.length = 0;
    position = Math.max(position + 1, reach.get(position) ?? 0);
    reach.clear();
  }

  if (issues.length === 0) {
    return { result: parsedPieces[0], issues, fragments: [], sourceMap };
  }
  const fragments = sourceMap.map(({ result, range }) => ({ result, range }));
  return { result: undefined, issues, fragments, sourceMap };
}

/**
 * The range inside the brackets of what fills `inner`, when that's in
 * brackets too, as `(x)` is in `((x))`, or else `inner`.
 */
function innermostInner<Result>(
  entries: readonly Entry<Result>[],
  inner: SourceRange,
): SourceRange {
  for (const entry of entries) {
    if (entry.inner !== undefined && sameRange(entry.range, inner)) {
      return entry.inner;
    }
    const found = innermostInner(entry.parts, inner);
    if (found !== inner) return found;
  }
  return inner;
}

function sameRange(a: SourceRange, b: SourceRange): boolean {
  return (
    a.start === b.start &&
    a.end === b.end &&
    a.path.length === b.path.length &&
    a.path.every((step, i) => sameStep(step, b.path[i]))
  );
}

/**
 * Whether issue `outer` is already about every item `inner` is about: the
 * parse can run into an issue again after skipping an item, or get stuck on
 * an item an issue already covers, as on the `)` of a `()` that's `empty`.
 * Such an issue is reported once.
 */
function covers(outer: Issue, inner: Issue): boolean {
  const { path, start, end } = outer.range;
  return (
    start <= inner.range.start &&
    inner.range.end <= end &&
    path.length === inner.range.path.length &&
    path.every((step, i) => sameStep(step, inner.range.path[i]))
  );
}

/** Steps are opaque, so plain data that looks the same is the same step. */
function sameStep(a: unknown, b: unknown): boolean {
  return Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);
}
