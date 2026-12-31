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
 * A `SourceRange` says which part of the input something came from, such as
 * where a mistake is. Use it to highlight that part.
 *
 * `start` and `end` work as they do in `slice`: `{ start: 1, end: 3 }` covers
 * the second and third items. So when you've parsed text, such as with
 * `latex().read(text)`, the part it covers is
 * `text.slice(range.start, range.end)`.
 *
 * The input can also have lists nested inside it, such as the numerator of a
 * fraction. A range inside one of those has a `path` that leads to the list,
 * and its `start` and `end` count within that list.
 */
export interface SourceRange {
  /**
   * The steps that lead to the nested list this range is in, outermost first.
   * It's empty for a range that isn't in a nested list. Each step is whatever
   * the parselet that parsed the list passed to {@link Reader.parseChild}.
   */
  readonly path: readonly unknown[];
  /** The index of the first item in the range. */
  readonly start: number;
  /**
   * The index just after the last item in the range. It's equal to `start` when
   * the range covers nothing, as it does for an `empty` issue.
   */
  readonly end: number;
}

/**
 * An `Issue` describes one problem that kept the input from parsing, such as an
 * unmatched bracket, and where it is. Parsing returns a list of them instead of
 * throwing an error, so you can show each problem to the user.
 */
export interface Issue {
  /**
   * What's wrong, such as `"unmatchedBracket"`. It's one of the built-in kinds
   * listed under {@link IssueKind}, or a kind that a parsing rule added.
   */
  readonly kind: IssueKind;
  /** The part of the input the issue is about. */
  readonly range: SourceRange;
}

/**
 * A `Fragment` is a part of the input that parsed even though the whole input
 * didn't. For example, `2+?3` has a problem in the middle, but its `2` and `3`
 * each parse on their own. Fragments let an app show or check the parts of an
 * unfinished expression that already make sense.
 *
 * @typeParam Result What the input is parsed into.
 */
export interface Fragment<Result> {
  /** What this part of the input parsed to. */
  readonly result: Result;
  /**
   * Where the fragment is in the input. It's never inside a nested list, such
   * as a numerator, so its `path` is always empty.
   */
  readonly range: SourceRange;
}

/**
 * A `SourceMapEntry` connects one parsed result to the part of the input it
 * came from. You can use it to highlight what someone typed for part of a
 * result, or to find the result for what they've selected.
 *
 * Entries form a tree that follows how the input was parsed. For `2+3×4`, the
 * entry for the sum covers everything, and its `parts` are the entries for `2`
 * and `3×4`. If the same object appears at two places in a result, such as a
 * shared constant, each place has an entry of its own.
 *
 * To find the range of something inside a result, walk down the tree along
 * with the result, and look for it in the `parts` at each level. If you parse
 * with `parseStructs` from `@bamboo-math/strands`, use the `rangeAt` function
 * on its result instead, which does this for you.
 *
 * There's an entry for what each parselet (parsing rule) returned, and for
 * each object it gave a range to with {@link Reader.giveRange}.
 *
 * @typeParam Result What the input is parsed into.
 */
export interface SourceMapEntry<Result> {
  /** The result this entry is for. */
  readonly result: Result;
  /** Where the result came from. */
  readonly range: SourceRange;
  /**
   * For a result written in brackets, the range between the brackets, if its
   * parselet gave one. With brackets around brackets, as in `((x))`, it's the
   * range inside the innermost pair.
   */
  readonly inner?: SourceRange;
  /**
   * The entries for the results that were parsed as part of this one, in the
   * order they were recorded. For an operator, the entry for what's on its left
   * comes first.
   */
  readonly parts: readonly SourceMapEntry<Result>[];
}

/**
 * An `ItemPair` says that two items in the input go together, such as an
 * opening bracket and its closing one. Something that draws the input can use
 * it to size the two to match, or to highlight one when the cursor is at the
 * other. You get them from {@link ParseResult.pairs}.
 *
 * If you're writing a parselet (a parsing rule), report a pair with
 * {@link Reader.givePair}.
 */
export interface ItemPair {
  /**
   * The steps that lead to the list both items are in, as in a
   * {@link SourceRange}. It's empty unless they're in a nested list, such as a
   * numerator.
   */
  readonly path: readonly unknown[];
  /** The index of the first item in its list. */
  readonly open: number;
  /** The index of the second item, in the same list. */
  readonly close: number;
}

/**
 * These are the options for {@link parse}. Most calls don't need any.
 *
 * @typeParam Item What's being parsed is a list of these, such as characters.
 */
export interface ParseOptions<Item> {
  /**
   * Returns the lists nested inside an item, such as the numerator and
   * denominator of a fraction. Give this if your items can hold other items
   * and you use {@link ParseResult.pairs}.
   *
   * It matters only when the input doesn't parse. Some nested lists may then
   * never have been looked at, such as those of an item that no parselet
   * recognizes. With this option, `parse` finds matching brackets in those too.
   *
   * @param item The item to look inside.
   * @param index The item's index in the list it's in.
   * @returns Each nested list, with the same `step` that a parselet passes to
   *   {@link Reader.parseChild} for it.
   */
  nestedIn?(
    item: Item,
    index: number,
  ): readonly { readonly items: readonly Item[]; readonly step: unknown }[];
}

/**
 * A `ParseResult` is what {@link parse} returns: either the parsed result, or
 * the problems that prevented one.
 *
 * If everything parsed, `result` is set, and `issues` and `fragments` are
 * empty. If not, `result` is `undefined`, `issues` says what's wrong, and
 * `fragments` has any parts that did parse.
 *
 * @typeParam Result What the input is parsed into.
 */
export interface ParseResult<Result> {
  /**
   * What the whole input parsed to, or `undefined` if there are any issues.
   */
  readonly result: Result | undefined;
  /**
   * Every problem that kept the input from parsing, in the order they appear in
   * it. Empty when there's a result.
   */
  readonly issues: readonly Issue[];
  /**
   * The parts of the input that parsed when the whole didn't, in the order they
   * appear in it. Empty when there's a result.
   */
  readonly fragments: readonly Fragment<Result>[];
  /**
   * Which part of the input each result came from. There's one top-level entry
   * for `result`, or one for each of the `fragments`, in the same order.
   */
  readonly sourceMap: readonly SourceMapEntry<Result>[];
  /**
   * The items that go together, such as matching brackets, including those in
   * nested lists. There can be pairs even where nothing parsed. For example,
   * `(1+)` has one, though its `+` is missing an operand. No two pairs share an
   * item, and no two overlap unless one is inside the other.
   */
  readonly pairs: readonly ItemPair[];
}

/** A source map entry while the parse is still recording. */
interface Entry<Result> {
  result: Result;
  range: SourceRange;
  inner?: SourceRange;
  parts: Entry<Result>[];
}

/**
 * Parses a list of items, such as characters, using parsing rules that you
 * provide. It has no rules of its own, so it doesn't understand any math by
 * itself.
 *
 * You probably don't need to call it. To parse math that someone typed, use
 * `parseStructs` from `@bamboo-math/strands`. To parse LaTeX, use `latex` from
 * `@bamboo-math/latex`. Both are built on this function. Call it yourself to
 * build a parser for a small language of your own.
 *
 * Each rule is called a parselet, and handles one piece of notation, such as
 * numbers or `+`. {@link Parselet} explains the kinds you can make.
 *
 * `parse` doesn't throw when there's a mistake in what it's parsing. It records
 * an issue, skips past the problem, and continues. So one mistake doesn't hide
 * the rest: you get every issue it finds, along with the fragments that did
 * parse. Empty input gives a single `empty` issue.
 *
 * In detail, when it gets stuck:
 *
 * - The issue it records comes from the most deeply nested parselet that
 *   declined there with one, or is `unexpected` if none did. An issue inside
 *   the range of one already recorded is dropped.
 * - It skips the item it's stuck on, and any more that a parselet starting
 *   there consumed before declining, such as the rest of a name.
 *
 * @param source The items to parse. For text, pass its characters:
 *   `[...text]`.
 * @param parselets The rules to use. They're tried in this order, and the
 *   first that recognizes what's next is used.
 * @param context Any extra information your parselets need, such as which
 *   names are functions. Each one can get it from {@link Reader.context}. Pass
 *   `null` if they don't need any.
 * @param options Settings for items that hold other items. Most calls don't
 *   need them.
 * @throws Whatever a parselet throws. A parselet should decline instead of
 *   throwing, so this means the parselet has a bug.
 *
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What the parselets build.
 * @typeParam Context The type of `context`.
 *
 * @example
 * ```ts
 * import {
 *   defineInfixParselet,
 *   defineLeafParselet,
 *   parse,
 *   type Parselet,
 * } from "@bamboo-math/parse";
 *
 * // A calculator that takes characters and builds numbers.
 * type Rule = Parselet<string, number, null>;
 *
 * const digit: Rule = defineLeafParselet({
 *   parse(reader) {
 *     const char = reader.consume((item) => /[0-9]/.test(item));
 *     return char === undefined ? undefined : Number(char);
 *   },
 * });
 *
 * const plus: Rule = defineInfixParselet({
 *   bindingPower: 10,
 *   associativity: "left",
 *   operator: (item) => item === "+",
 *   parse(reader, left) {
 *     const right = reader.parseRight();
 *     if (right === undefined) return reader.decline("missingOperand");
 *     return left + right;
 *   },
 * });
 *
 * // The higher binding power makes `×` hold its numbers tighter than `+`.
 * const times: Rule = defineInfixParselet({
 *   bindingPower: 20,
 *   associativity: "left",
 *   operator: (item) => item === "×",
 *   parse(reader, left) {
 *     const right = reader.parseRight();
 *     if (right === undefined) return reader.decline("missingOperand");
 *     return left * right;
 *   },
 * });
 *
 * const rules = [digit, plus, times];
 * parse([..."2+3×4"], rules, null).result; // → 14
 * parse([..."2+"], rules, null).issues;
 * // → [{ kind: "missingOperand", range: { path: [], start: 1, end: 2 } }]
 * ```
 */
export function parse<Item, Result, Context>(
  source: readonly Item[],
  parselets: readonly Parselet<Item, Result, Context>[],
  context: Context,
  options: ParseOptions<Item> = {},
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
  /**
   * The pairs reported so far by the parselet running now and the results
   * inside it: those of the parse itself, outside every parselet.
   */
  let pairs: ItemPair[] = [];
  const keptPairs = pairs;
  /** The pairs reported by parselets that then declined. */
  const triedPairs: ItemPair[] = [];
  /**
   * For each source read, by its path as JSON: where an operand has been
   * tried, and the item each pair reported so far closes at, by where it
   * opens. A search for a pair's second item uses them to read nothing twice.
   */
  const read = new Map<
    string,
    { tried: Set<number>; closes: Map<number, number> }
  >();
  const readAt = (key: string) => {
    const found = read.get(key) ?? { tried: new Set(), closes: new Map() };
    read.set(key, found);
    return found;
  };
  /** What's been read of the source being read. */
  let reading = readAt("");
  let pathKey = "";
  /** Whether what's being parsed is only searched for pairs. */
  let searching = false;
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
   * everything recorded while it ran is dropped, except that its pairs are
   * kept apart, for a parse that fails.
   */
  function attempt(
    from: number,
    run: () => Result | undefined,
    takesLeft = false,
  ): Result | undefined {
    const start = position;
    const outer = parts;
    const own: Entry<Result>[] = [];
    const outerPairs = pairs;
    const ownPairs: ItemPair[] = [];
    parts = own;
    pairs = ownPairs;
    depth++;
    let result: Result | undefined;
    try {
      result = run();
    } finally {
      depth--;
      parts = outer;
      pairs = outerPairs;
    }
    if (result === undefined) {
      triedPairs.push(...ownPairs);
      position = start;
      return undefined;
    }
    pairs.push(...ownPairs);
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
    reading.tried.add(from);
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
   * Moves to the next item that passes `test`, or to the end of the source,
   * and returns whether one did. What's in between is searched for pairs, so
   * an item inside a pair isn't found. Nothing parsed on the way is recorded,
   * and neither are its issues. Each gap is parsed from at most once in all
   * the searches of a parse, which keeps brackets nested deep in a source
   * that doesn't parse from taking exponentially long.
   */
  function skipTo(test: (item: Item) => boolean): boolean {
    const outer = { parts, searching };
    const known = candidates.length;
    parts = [];
    searching = true;
    try {
      while (position < end) {
        if (test(items[position]!)) return true;
        const close = reading.closes.get(position);
        if (close !== undefined && close < end) {
          position = close + 1;
        } else if (reading.tried.has(position)) {
          position++;
        } else {
          // Stays where it is when nothing parses, now that it's been tried.
          parseExpression(-Infinity, false);
        }
      }
      return false;
    } finally {
      ({ parts, searching } = outer);
      candidates.length = known;
    }
  }

  /** Calls `run` with `child`, a source nested in the one being read. */
  function within<Returned>(
    child: readonly Item[],
    step: unknown,
    run: () => Returned,
  ): Returned {
    const outer = { items, path, pathKey, reading, position, end, scopes };
    items = child;
    path = [...path, step];
    pathKey += `${JSON.stringify(step)}/`;
    reading = readAt(pathKey);
    position = 0;
    end = child.length;
    scopes = new Map(
      [...scopes].filter(([scope]) => scope.reachesNestedSources),
    );
    try {
      return run();
    } finally {
      ({ items, path, pathKey, reading, position, end, scopes } = outer);
    }
  }

  /** Searches the sources nested in the one being read that nothing read. */
  function searchNested(): void {
    if (options.nestedIn === undefined) return;
    for (const [index, item] of items.entries()) {
      for (const { items: child, step } of options.nestedIn(item, index)) {
        const isRead = read.has(`${pathKey}${JSON.stringify(step)}/`);
        within(child, step, () => {
          if (!isRead) skipTo(() => false);
          searchNested();
        });
      }
    }
  }

  /**
   * Where no operand starts, proposes a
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
   * Runs an infix or postfix parselet on `left`. An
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
        if (
          !searching &&
          ownPath.length === 0 &&
          position > (reach.get(start) ?? 0)
        ) {
          reach.set(start, position);
        }
        return item;
      },
      get gap() {
        return position;
      },
      parseChild(child, step) {
        return within(child, step, () => {
          const result = parseExpression(-Infinity, false);
          if (position === child.length && child.length > 0) return result;
          // Stuck, or empty: the issue is the asking parselet's, so an issue
          // from a parselet inside the child is deeper and wins.
          const range =
            child.length === 0
              ? { path, start: 0, end: 0 }
              : { path, start: position, end: position + 1 };
          const kind = child.length === 0 ? "empty" : "unexpected";
          candidates.push({ issue: { kind, range }, depth });
          skipTo(() => false);
          return undefined;
        });
      },
      parseRight({
        bindingPower: limit = own,
        juxtaposed: isJuxtaposed = false,
        end: stop,
      } = {}) {
        startsJuxtaposed = isJuxtaposed;
        const outer = end;
        if (stop !== undefined) end = Math.min(end, stop);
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
      givePair(open, close) {
        pairs.push({ path: ownPath, open, close });
        // The first pair reported for an item is the one a search skips over.
        if (!reading.closes.has(open)) reading.closes.set(open, close);
      },
      skipTo,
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
    return {
      result: parsedPieces[0],
      issues,
      fragments: [],
      sourceMap,
      pairs: withoutConflicts(keptPairs),
    };
  }
  searchNested();
  const fragments = sourceMap.map(({ result, range }) => ({ result, range }));
  return {
    result: undefined,
    issues,
    fragments,
    sourceMap,
    pairs: withoutConflicts([...keptPairs, ...triedPairs]),
  };
}

/**
 * The pairs that don't share an item with an earlier one or cross it, in the
 * order given: what parsed comes first, so it wins over what was only tried.
 */
function withoutConflicts(pairs: readonly ItemPair[]): ItemPair[] {
  /** The pairs kept in each source, by its path as JSON. */
  const kept = new Map<string, ItemPair[]>();
  return pairs.filter((pair) => {
    const key = JSON.stringify(pair.path);
    const others = kept.get(key) ?? [];
    kept.set(key, others);
    const { open, close } = pair;
    const conflicts = others.some(
      (other) =>
        !(
          close < other.open ||
          other.close < open ||
          (open < other.open && other.close < close) ||
          (other.open < open && close < other.close)
        ),
    );
    if (!conflicts) others.push(pair);
    return !conflicts;
  });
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
