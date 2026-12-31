import {
  parse,
  type Issue,
  type IssueKind,
  type SourceMapEntry,
  type SourceRange,
} from "@bamboo-math/parse";
import {
  bindingAt,
  children,
  type Context,
  type Node,
  type NodeKind,
  type NodeOf,
  type PathStep as StructsPathStep,
} from "@bamboo-math/structs";
import type { StructsParselet } from "./syntax/shared.js";
import {
  checkPosition,
  samePath,
  sharedDepth,
  slotStrand,
  strandAt,
  type PathStep,
  type Position,
  type SlotAddress,
} from "./position.js";
import type { SlotArrayItem } from "./layout.js";
import type { Bead, Strand } from "./strand.js";

/**
 * Marks a stretch of neighboring beads in some typed math, much like a text
 * selection. A bead is one item, such as a character or a whole fraction.
 * {@link parseStructs} uses ranges to say which beads a problem is about, or
 * which beads a part of the result came from.
 *
 * A range goes from one gap between beads to another. In `x+1`, the range of
 * `+` starts at gap 1 and ends at gap 2. A math input's selection uses the same
 * positions, so you can select a range to show someone where it is. If `start`
 * and `end` are the same, the range is empty.
 */
export interface PositionRange {
  /** The gap just before the first bead. */
  start: Position;
  /**
   * The gap just after the last bead. It's always in the same strand as
   * `start`, so a range never begins inside a fraction and ends outside it.
   */
  end: Position;
}

/**
 * Says which beads a part of the parsed math came from. You get one from
 * {@link StructsParseResult}'s `rangeAt`, or as a {@link LocatedNode}'s
 * `range`.
 *
 * Brackets are included. For the `x` in `((x))`, the range from `start` to
 * `end` covers all five characters, and `inner` covers just the `x`. Brackets
 * that only group don't become a separate part of the result, which is why they
 * belong to the range of what's inside them.
 */
export interface NodeRange extends PositionRange {
  /**
   * What's inside the innermost brackets, such as the `x` of `((x))`. It's
   * absent when there are no brackets.
   */
  inner?: PositionRange;
}

/**
 * Describes one problem that kept some typed math from being understood, such
 * as the `+` in `2x+` with nothing after it. {@link parseStructs} returns these
 * in `issues`. Use `kind` to choose a message for the user, and `range` to show
 * where the problem is.
 */
export interface StructsIssue {
  /**
   * What kind of problem it is. The common ones are:
   *
   * - `empty`: nothing is written where math is needed, as in `()` or an
   *   empty numerator.
   * - `missingOperand`: an operator has nothing on one side, as in `2x+`.
   * - `unmatchedBracket`: a bracket has no partner, as in `(1`.
   * - `unexpected`: something doesn't make sense where it is.
   * - `unsupported`: this notation can't be understood, often because the
   *   grammar has no rule for it.
   *
   * A grammar can add its own. The default one also has `missingDifferential`
   * (an integral without its `dx`), `notARelation` (a line of a system that
   * isn't an equation or inequality) and `notACondition` (a piecewise case
   * whose condition isn't one).
   */
  kind: IssueKind;
  /** Where the problem is, such as the operator that's missing something. */
  range: PositionRange;
  /**
   * For an `unsupported` issue about one structure, the kind of structure it
   * is, such as `"limit"`. Use it to tell the user what isn't supported. It's
   * absent when the problem is about a plain character or several beads.
   */
  beadType?: string;
}

/**
 * Holds a part of the typed math that made sense, even though the whole didn't.
 * For example, `2x+` is incomplete, but {@link parseStructs} still gives you
 * `2x` in its `fragments`.
 */
export interface StructsFragment {
  /** What the part means, as a struct. */
  result: Node;
  /** Where the part is in the typed math. */
  range: PositionRange;
}

/**
 * Says where two matching brackets are, such as the `(` and `)` of `(1+2)`.
 * {@link parseStructs} lists them in `pairs`. They're useful for highlighting a
 * bracket's partner. Absolute value bars count too.
 */
export interface BeadPair {
  /**
   * The steps down to the strand (list of beads) that the
   * brackets are in, such as into a numerator. Empty when they're at the top
   * level.
   */
  path: readonly PathStep[];
  /** The index of the opening bracket in that strand. */
  open: number;
  /** The index of the closing bracket in that strand. */
  close: number;
}

/**
 * Lists some beads that belong together but may be spread out, such as the two
 * `+` signs in `a+b+c`. A {@link LocatedNode} uses one for its `own` beads and
 * one for its `brackets`, so you can highlight them.
 */
export interface BeadGroup {
  /**
   * The beads, as stretches of neighbors, in reading order. Each stretch is
   * within one strand. It's empty when the group has no beads.
   */
  readonly runs: readonly PositionRange[];
}

/**
 * Connects one part of the parsed math to the beads it came from. Use it to
 * highlight a term, find out what's under the caret, or see which larger
 * expression something is part of. You get these from the `nodes`, `nodeAround`
 * and `locatedAt` methods of a {@link StructsParseResult}.
 *
 * A part of the result that nobody typed doesn't have one. For example, √x is
 * stored as a root with an index of 2, but there's no 2 on the page to point
 * to.
 */
export interface LocatedNode<N extends Node = Node> {
  /** The part of the result, as a struct. */
  node: N;
  /**
   * The whole tree that the node is in: the complete result, or the fragment's
   * result if the math didn't fully parse.
   */
  root: Node;
  /**
   * The way from `root` to the node, such as `["args", 1]` for the second term
   * of a sum. It's empty when the node is `root` itself.
   */
  path: StructsPathStep[];
  /** Where the node was typed, including any brackets around it. */
  range: NodeRange;
  /**
   * The nearest larger part that was typed, or `undefined` when the node is
   * `root`. Parts that nobody typed are skipped, so this isn't always the
   * node's direct parent in the tree.
   */
  parent: LocatedNode | undefined;
  /**
   * The beads that belong to this node itself, not to anything inside it. For
   * `a+b`, that's just the `+`.
   *
   * Brackets around the node aren't included; see `brackets`. Neither is a bead
   * that has other nodes in its slots, such as the fraction bead of x/2. Beads
   * in those slots that aren't part of any inner node are included.
   */
  readonly own: BeadGroup;
  /**
   * The brackets around the node, such as both parentheses of `(a+b)`. It's
   * empty when the node isn't in brackets.
   */
  readonly brackets: BeadGroup;
  /**
   * Finds what gives this symbol its values, when that's something in the math
   * itself. For example, in `∑` over `n` from 1 to 5, each `n` is bound by the
   * sum. Returns `undefined` for a variable whose value comes from outside, and
   * for a node that isn't a symbol.
   *
   * A symbol can be bound by a sum or product, a definite integral, a limit, a
   * set such as `{k | k ∈ ℤ}`, a lambda, or a function definition such as
   * `f(x) = x²`. It works both where the symbol is introduced and where it's
   * used, so both `x`s of `f(x) = x²` give the same answer. If several could
   * bind it, the innermost one does.
   */
  boundBy(): SymbolBinding | undefined;
}

/**
 * Says what gives a symbol its values, such as the sum that `n` counts through.
 * You get one from the `boundBy` method of a {@link LocatedNode}.
 */
export interface SymbolBinding {
  /**
   * The sum, integral or other math that the symbol gets its values from. If
   * that part wasn't typed itself, this is the nearest typed part around it.
   */
  binder: LocatedNode;
  /**
   * Which of the binder's symbols this is, counting from 0. It's only above 0
   * when the binder introduces several, as a function of `x` and `y` does: `y`
   * is `1`.
   */
  index: number;
}

/**
 * Holds everything {@link parseStructs} found out about some typed math. If all
 * of it made sense, `result` is its meaning, as a struct. If not, `result` is
 * `undefined`, `issues` says what's wrong, and `fragments` has the parts that
 * did make sense.
 *
 * The methods connect that meaning back to what was typed. Use them to
 * highlight part of an expression, or to find out what's at the caret.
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
 * const { parselets } = resolveGrammar([defaultGrammar()]);
 * const parsed = parseStructs(chars("2x+1"), parselets, {});
 *
 * if (parsed.result) {
 *   // What's at the caret, between the 2 and the x?
 *   const located = parsed.nodeAround({ path: [], gap: 1 });
 *   located?.node; // → the number 2
 *   located?.parent?.node; // → the product 2x
 * } else {
 *   for (const issue of parsed.issues) {
 *     console.log(issue.kind, issue.range);
 *   }
 * }
 * ```
 */
export interface StructsParseResult {
  /**
   * What the math means, as a struct, or `undefined` if some of it couldn't be
   * understood.
   */
  readonly result: Node | undefined;
  /**
   * The problems that kept the math from being understood. Empty when there's a
   * `result`.
   */
  readonly issues: readonly StructsIssue[];
  /**
   * The parts that made sense on their own when the whole didn't, such as the
   * `2x` of `2x+`. Empty when there's a `result`.
   */
  readonly fragments: readonly StructsFragment[];
  /**
   * Every pair of matching brackets, anywhere in the math, with inner pairs
   * before the ones around them. Brackets are paired even when what's inside
   * them doesn't make sense yet, as in `(1+)`, or when they're in a structure
   * the grammar doesn't handle. A bracket without a partner isn't listed. Pairs
   * never overlap partway or share a bracket.
   */
  readonly pairs: readonly BeadPair[];
  /**
   * Finds where a part of the result was typed. Use it when you have a path
   * into the struct, and want the beads to highlight.
   *
   * A part that nobody typed, such as the index 2 of a square root, gets the
   * range of what's around it. If the same value appears twice, as `π` does in
   * `π+π`, each path has its own range.
   *
   * @param path The way from `root` to the part, such as `["args", 1]` for
   *   the second term of a sum.
   * @param root The tree that `path` starts from. Defaults to `result`. To
   *   look in a fragment, pass that fragment's `result`.
   * @returns The range, or `undefined` when there's nothing at that path.
   */
  rangeAt(path: readonly StructsPathStep[], root?: Node): NodeRange | undefined;
  /**
   * Finds the part of the result at a path, along with where it was typed, what
   * it's inside and which beads are its own. If you only need its range, use
   * `rangeAt`.
   *
   * @param path The way from `root` to the part, such as `["args", 1]` for
   *   the second term of a sum.
   * @param root The tree that `path` starts from. Defaults to `result`. To
   *   look in a fragment, pass that fragment's `result`.
   * @returns The part, or `undefined` when there's nothing at that path or
   *   nobody typed it, such as the index 2 of a square root.
   */
  locatedAt(
    path: readonly StructsPathStep[],
    root?: Node,
  ): LocatedNode | undefined;
  /**
   * Finds the smallest part of the math at a position, such as what's under the
   * caret. In `2x+1` with the caret after the `2`, that's the number 2. From
   * there, follow `parent` to reach the larger parts around it.
   *
   * A part counts when the position is inside it, at either of its edges, or in
   * a structure within it, such as a numerator. When the position is between
   * two parts, the one before it is chosen. Something inside a slot is chosen
   * over what holds the slot, so a position in the exponent of `x₁²` finds the
   * exponent. The name of a function can be found too, such as the `sin` of
   * `sin x`.
   *
   * If the math didn't fully parse, this looks in the first fragment that has
   * something at the position.
   *
   * @param position Where to look, such as a math input's caret.
   * @returns The part, or `undefined` when nothing there was understood or
   *   the position isn't in the math.
   */
  nodeAround(position: Position): LocatedNode | undefined;
  /**
   * Lists every part of the result, each with where it was typed. If the math
   * didn't fully parse, it lists the parts of every fragment. Pass a `kind` to
   * get only the parts of that kind, such as the variables.
   *
   * Each part comes before the parts inside it, and otherwise they're in
   * reading order. The exception is parts in different slots of one structure,
   * which come in the order that `children` from `@bamboo-math/structs` gives.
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
   * const { parselets } = resolveGrammar([defaultGrammar()]);
   * const parsed = parseStructs(chars("x+y"), parselets, {});
   * const symbols = parsed.nodes("symbol"); // the x and the y
   * ```
   */
  nodes(): LocatedNode[];
  /**
   * Lists only the parts of one kind.
   *
   * @param kind The kind of struct to list, such as `"symbol"` for variables.
   */
  nodes<K extends NodeKind>(kind: K): LocatedNode<NodeOf<K>>[];
}

/**
 * Works out what typed math means. Give it a strand (math as it was typed, such
 * as the contents of a math input), and the `result` it returns is a struct (an
 * object describing the mathematical meaning), which you can then evaluate,
 * simplify or compare.
 *
 * If the math is incomplete or invalid, such as `2x+`, `parseStructs` doesn't
 * throw. Instead, `result` is `undefined`, `issues` says what's wrong and
 * where, and `fragments` holds the parts that did make sense, such as `2x`.
 *
 * @param strand The typed math. To make one from plain characters, use
 *   {@link chars}.
 * @param parselets The rules for reading math notation. For Bamboo's standard
 *   rules, use `resolveGrammar([defaultGrammar()]).parselets`.
 * @param context What the names in the math stand for. For example, `f(x)`
 *   means `f` times `x` unless the context says that `f` is a function. Pass
 *   `{}` if you have nothing to declare. Common functions such as `sin` work
 *   without being declared.
 * @returns An object with the `result`, or the `issues` and `fragments`. It
 *   also has methods for finding which beads each part of the result came from.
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
 * const { parselets } = resolveGrammar([defaultGrammar()]);
 *
 * parseStructs(chars("2x+1"), parselets, {}).result;
 * // → the sum 2x + 1
 *
 * parseStructs(chars("2x+"), parselets, {}).issues;
 * // → [{ kind: "missingOperand", range: … }], pointing at the "+"
 * ```
 *
 * @example
 * ```ts
 * import {
 *   chars,
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 * import { defaultFunctions } from "@bamboo-math/structs";
 *
 * const { parselets } = resolveGrammar([defaultGrammar()]);
 *
 * // Declare `f` as a function, and keep the usual ones, such as `sin`.
 * const context = {
 *   functions: [...defaultFunctions, { name: "f", parenthesesRequired: true }],
 * };
 * parseStructs(chars("f(x)"), parselets, context).result;
 * // → f called with x, instead of f times x
 * ```
 */
export function parseStructs(
  strand: Strand,
  parselets: readonly StructsParselet[],
  context: Context,
): StructsParseResult {
  const parsed = parse(strand, parselets, context, {
    nestedIn: (bead, index) =>
      slotsOf(bead).map((address) => ({
        items: slotStrand(bead, address)!,
        step: { bead: index, ...address },
      })),
  });
  const { result } = parsed;
  /** The complete result, or else every fragment's result. */
  const roots =
    result === undefined
      ? parsed.fragments.map((fragment) => fragment.result)
      : [result];

  // A source map for each root: every node's range, keyed by its structs
  // path. The core's map is a tree of entries, each holding the entries
  // recorded while it was parsed, so each child of a node is matched to an
  // entry among the parts of the node's entry: the first one for that object,
  // in the order they were recorded, that a sibling hasn't taken. That's how
  // π in `π+π` gets a range at each path. A child not found there is looked
  // for among the parts of the entries around it, innermost first, as the
  // subscript of `x₁`, whose parselet gave `x₁` a range after parsing the
  // subscript. A node with no entry at all, such as a square root's 2, gets
  // the range of the node around it.
  const sourceMaps = new Map(
    roots.map((root, i) => {
      const ranges = new Map<string, NodeRange>();
      /** The paths of the nodes with ranges of their own. */
      const ownRanges = new Set<string>();
      /** The entries already matched to nodes, by the entry they're in. */
      const taken = new Map<Entry, Set<Entry>>();
      const takenIn = (entry: Entry) => {
        const set = taken.get(entry) ?? new Set<Entry>();
        taken.set(entry, set);
        return set;
      };
      const map = (
        node: Node,
        path: StructsPathStep[],
        range: NodeRange,
        /** The entries around the node, innermost (its own, if any) first. */
        around: readonly Entry[],
        own: boolean,
      ) => {
        ranges.set(pathKey(path), range);
        if (own) ownRanges.add(pathKey(path));
        for (const [child, steps] of children(node)) {
          const childPath = [...path, ...steps];
          const found = matchEntry(around, child, takenIn);
          if (found === undefined) {
            const { start, end } = range;
            map(child, childPath, { start, end }, around, false);
          } else {
            map(child, childPath, toNodeRange(found), [found, ...around], true);
          }
        }
      };
      const entry = parsed.sourceMap[i]!;
      map(root, [], toNodeRange(entry), [entry], true);
      return [root, { ranges, ownRanges }];
    }),
  );

  /** Every located node, worked out the first time it's asked for. */
  let cache:
    | {
        list: LocatedNode[];
        byPath: Map<Node, Map<string, LocatedNode>>;
      }
    | undefined;
  const located = () => {
    if (cache !== undefined) return cache;
    const list: LocatedNode[] = [];
    const byPath = new Map<Node, Map<string, LocatedNode>>();
    for (const [root, { ranges, ownRanges }] of sourceMaps) {
      const paths = new Map<string, LocatedNode>();
      byPath.set(root, paths);
      /** The located nodes in a node, as trees, nearest first. */
      const collect = (
        node: Node,
        path: StructsPathStep[],
        parent: LocatedNode | undefined,
      ): LocatedTree[] => {
        const key = pathKey(path);
        if (!ownRanges.has(key)) {
          return children(node).flatMap(([child, steps]) =>
            collect(child, [...path, ...steps], parent),
          );
        }
        const range = ranges.get(key)!;
        let inside: LocatedTree[] = [];
        let own: BeadGroup | undefined;
        const here: LocatedNode = {
          node,
          root,
          path,
          range,
          parent,
          boundBy() {
            const found = bindingAt(root, path);
            if (found === undefined) return undefined;
            // The binder, or the nearest located node around it.
            for (let end = found.binder.length; end >= 0; end--) {
              const binder = paths.get(pathKey(found.binder.slice(0, end)));
              if (binder) return { binder, index: found.index };
            }
            return undefined;
          },
          get own() {
            own ??= {
              runs: ownRuns(
                strand,
                range,
                inside.map((tree) => tree.located.range),
              ),
            };
            return own;
          },
          brackets: { runs: bracketRuns(range) },
        };
        paths.set(key, here);
        inside = children(node)
          .flatMap(([child, steps]) =>
            collect(child, [...path, ...steps], here),
          )
          .sort((a, b) =>
            compareStarts(a.located.range.start, b.located.range.start),
          );
        return [{ located: here, inside }];
      };
      const flatten = (tree: LocatedTree) => {
        list.push(tree.located);
        tree.inside.forEach(flatten);
      };
      collect(root, [], undefined).forEach(flatten);
    }
    cache = { list, byPath };
    return cache;
  };

  return {
    result,
    issues: parsed.issues.map((issue) => toStructsIssue(strand, issue)),
    fragments: parsed.fragments.map((fragment) => ({
      result: fragment.result,
      range: toPositionRange(fragment.range),
    })),
    pairs: parsed.pairs
      .map(({ path, open, close }) => ({
        path: path as readonly PathStep[],
        open,
        close,
      }))
      .sort(innermostFirst),
    rangeAt(path, root = result) {
      if (root === undefined) return undefined;
      return sourceMaps.get(root)?.ranges.get(pathKey(path));
    },
    nodeAround(position) {
      if (!isIn(strand, position)) return undefined;
      for (const [root, { ranges, ownRanges }] of sourceMaps) {
        // Only nodes with ranges of their own count. A node without one only
        // borrows the range around it, so the nodes inside it are searched
        // whatever that range is.
        const find = (
          node: Node,
          path: StructsPathStep[],
        ): LocatedNode | undefined => {
          const own = ownRanges.has(pathKey(path));
          if (own && !isAround(ranges.get(pathKey(path))!, position)) {
            return undefined;
          }
          // A node found in a slot is smaller than one whose range only has
          // the slot's bead in it, as the exponent of x₁² is smaller than x₁,
          // whose range is the script bead.
          let best: LocatedNode | undefined;
          for (const [child, steps] of children(node)) {
            const found = find(child, [...path, ...steps]);
            if (found && (!best || depthOf(found) > depthOf(best))) {
              best = found;
            }
          }
          if (best) return best;
          return own
            ? located().byPath.get(root)!.get(pathKey(path))
            : undefined;
        };
        const found = find(root, []);
        if (found) return found;
      }
      return undefined;
    },
    locatedAt(path, root = result) {
      if (root === undefined) return undefined;
      return located().byPath.get(root)?.get(pathKey(path));
    },
    nodes(kind?: NodeKind) {
      const { list } = located();
      return kind === undefined
        ? [...list]
        : list.filter((n) => n.node.kind === kind);
    },
  } as StructsParseResult;
}

/**
 * The beads in `range`, inside its brackets, that none of the ranges `inside`
 * it cover, as runs in reading order. A bead with one of those ranges in a
 * slot isn't counted, but the beads in its slots are looked through.
 */
function ownRuns(
  strand: Strand,
  range: NodeRange,
  inside: readonly NodeRange[],
): PositionRange[] {
  const runs: PositionRange[] = [];
  const { start, end } = range.inner ?? range;
  const walk = (path: PathStep[], from: number, to: number) => {
    const beads = strandAt(strand, path);
    let runStart: number | undefined;
    const close = (gap: number) => {
      if (runStart !== undefined) {
        runs.push({
          start: { path, gap: runStart },
          end: { path, gap },
        });
      }
      runStart = undefined;
    };
    for (let index = from; index < to; index++) {
      const covered = inside.some(
        (child) =>
          samePath(child.start.path, path) &&
          child.start.gap <= index &&
          index < child.end.gap,
      );
      const holds = inside.some(
        (child) =>
          child.start.path.length > path.length &&
          sharedDepth(child.start.path, path) === path.length &&
          child.start.path[path.length]!.bead === index,
      );
      if (!covered && !holds) {
        runStart ??= index;
        continue;
      }
      close(index);
      if (holds) {
        for (const address of slotsOf(beads[index]!)) {
          const slotPath = [...path, { bead: index, ...address } as PathStep];
          walk(slotPath, 0, strandAt(strand, slotPath).length);
        }
      }
    }
    close(to);
  };
  walk(start.path, start.gap, end.gap);
  return runs;
}

/** Orders pairs so that a pair comes before any it's inside of. */
function innermostFirst(a: BeadPair, b: BeadPair): number {
  return b.path.length - a.path.length || a.close - a.open - (b.close - b.open);
}

/** The beads of a range outside the range inside its brackets, as runs. */
function bracketRuns(range: NodeRange): PositionRange[] {
  const { inner } = range;
  if (inner === undefined) return [];
  return [
    { start: range.start, end: inner.start },
    { start: inner.end, end: range.end },
  ].filter((run) => run.start.gap < run.end.gap);
}

/** The addresses of a bead's slots that hold strands, in its slots' order. */
function slotsOf(bead: Bead): SlotAddress[] {
  const addresses: SlotAddress[] = [];
  const isBead = (value: unknown) =>
    typeof value === "object" && value !== null && "properties" in value;
  for (const [name, contents] of Object.entries(bead.slots)) {
    if (contents === null || contents.length === 0) continue;
    if (isBead(contents[0])) {
      addresses.push({ slot: name });
    } else if (Array.isArray(contents[0])) {
      (contents as SlotArrayItem[][]).forEach((cells, row) =>
        cells.forEach((cell, col) => {
          for (const [slot, inside] of Object.entries(cell)) {
            if (inside !== null) {
              addresses.push({ array: name, row, col, slot });
            }
          }
        }),
      );
    } else {
      (contents as SlotArrayItem[]).forEach((item, index) => {
        for (const [slot, inside] of Object.entries(item)) {
          if (inside !== null) {
            addresses.push({ array: name, item: index, slot });
          }
        }
      });
    }
  }
  return addresses;
}

/** A located node and the located nodes in it, in reading order. */
interface LocatedTree {
  located: LocatedNode;
  inside: LocatedTree[];
}

/**
 * Which of two positions comes first in reading order, where they're in one
 * strand, or one is in a slot of a bead in the other's strand. Positions in
 * different slots of one bead are neither first.
 */
function compareStarts(a: Position, b: Position): number {
  const depth = sharedDepth(a.path, b.path);
  /** A gap, or a bead between its two gaps. */
  const place = ({ path, gap }: Position) =>
    depth < path.length ? path[depth]!.bead + 0.5 : gap;
  return place(a) - place(b);
}

const pathKey = (path: readonly StructsPathStep[]) => JSON.stringify(path);

/** How many strands deep a located node's beads are. */
const depthOf = (located: LocatedNode) => located.range.start.path.length;

type Entry = SourceMapEntry<Node>;

/**
 * The entry for `node` among the parts of the entries `around` it, innermost
 * first, which it then takes, so a sibling that's the same object gets the
 * next one.
 */
function matchEntry(
  around: readonly Entry[],
  node: Node,
  takenIn: (entry: Entry) => Set<Entry>,
): Entry | undefined {
  for (const entry of around) {
    const taken = takenIn(entry);
    const found = findEntry(entry.parts, node, taken);
    if (found !== undefined) {
      taken.add(found);
      return found;
    }
  }
  return undefined;
}

/**
 * The first entry for `node` among `entries` and the entries inside them, in
 * the order they were recorded, skipping those in `taken` and everything
 * inside them.
 */
function findEntry(
  entries: readonly Entry[],
  node: Node,
  taken: ReadonlySet<Entry>,
): Entry | undefined {
  for (const entry of entries) {
    if (taken.has(entry)) continue;
    if (entry.result === node) return entry;
    const found = findEntry(entry.parts, node, taken);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** An entry's range in positions, with the range inside its brackets. */
function toNodeRange(entry: Entry): NodeRange {
  const range: NodeRange = toPositionRange(entry.range);
  if (entry.inner !== undefined) range.inner = toPositionRange(entry.inner);
  return range;
}

/**
 * An issue from the core in positions. An `unsupported` one whose range is a
 * single bead other than a char also names that bead's type: the core's
 * issues carry only a kind and a range, and the range is enough to tell.
 */
function toStructsIssue(strand: Strand, issue: Issue): StructsIssue {
  const range = toPositionRange(issue.range);
  const structsIssue: StructsIssue = { kind: issue.kind, range };
  if (issue.kind === "unsupported" && range.end.gap - range.start.gap === 1) {
    const bead = strandAt(strand, range.start.path)[range.start.gap];
    if (bead !== undefined && bead.type !== "char") {
      structsIssue.beadType = bead.type;
    }
  }
  return structsIssue;
}

/**
 * A range from the core in positions. The steps of its path are the beads
 * path steps the parselets gave for each nested strand.
 */
function toPositionRange(range: SourceRange): PositionRange {
  const path = range.path as PathStep[];
  return {
    start: { path, gap: range.start },
    end: { path, gap: range.end },
  };
}

/** Whether a position points into the contents. */
function isIn(strand: Strand, position: Position): boolean {
  try {
    checkPosition(strand, position);
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether a position is inside a range or at either end of it, or anywhere in
 * a slot of one of the range's beads.
 */
function isAround(range: PositionRange, position: Position): boolean {
  const { path, gap: start } = range.start;
  const end = range.end.gap;
  if (samePath(path, position.path)) {
    return start <= position.gap && position.gap <= end;
  }
  const step = position.path[path.length];
  return (
    step !== undefined &&
    sharedDepth(path, position.path) === path.length &&
    start <= step.bead &&
    step.bead < end
  );
}
