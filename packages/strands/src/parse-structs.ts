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
 * A run of beads in one strand, given as the
 * positions before its first bead and after its last. A selection from
 * `start` to `end` selects exactly those beads. When `start` and `end` are
 * the same position, the range is empty.
 */
export interface PositionRange {
  /** The position before the first bead. */
  start: Position;
  /**
   * The position after the last bead, in the same
   * strand as `start`.
   */
  end: Position;
}

/**
 * The beads a node in a parse result was parsed
 * from. Brackets around a node don't make a node of their own, so `x`, `(x)`
 * and `((x))` all parse to the same symbol. The range covers the outermost
 * brackets, and `inner` covers what's inside the innermost ones.
 */
export interface NodeRange extends PositionRange {
  /**
   * For a node written in brackets, the beads
   * inside them: the `x` of `((x))`. Absent when the node has no brackets.
   */
  inner?: PositionRange;
}

/**
 * A problem in the beads that keeps them from
 * parsing, with the beads it's about, such as an operator with nothing
 * after it.
 */
export interface StructsIssue {
  /**
   * What kind of problem it is, such as `empty`,
   * `missingOperand` or `unsupported`.
   */
  kind: IssueKind;
  /**
   * The beads the problem is about, such as the
   * operator that's missing an operand.
   */
  range: PositionRange;
  /**
   * For an `unsupported` issue about one bead
   * that isn't a char, that bead's type, such as `"sum"`. Use it to say
   * which kind of bead the grammar doesn't understand.
   */
  beadType?: string;
}

/**
 * A part of the beads that parsed on its own when
 * the whole strand didn't, such as the `12` of `12+`.
 */
export interface StructsFragment {
  /** The struct the part parsed to. */
  result: Node;
  /** The beads the part was parsed from. */
  range: PositionRange;
}

/**
 * Two beads of one strand that go together, such as
 * an opening bracket and its closing one.
 */
export interface BeadPair {
  /** The path of the strand both beads are in. */
  path: readonly PathStep[];
  /** The index of the first bead in its strand. */
  open: number;
  /** The index of the second bead. */
  close: number;
}

/**
 * Some of a located node's beads, which need not
 * be next to each other or in the same strand, such as both `d`s of
 * `dy/dx`.
 */
export interface BeadGroup {
  /**
   * The beads as runs, each in one strand, in
   * reading order. Empty when the group has no beads.
   */
  readonly runs: readonly PositionRange[];
}

/**
 * A node from a parse result together with where
 * it came from: the beads it was parsed from, its path in the result, and
 * the located node it's inside. Get them from a {@link StructsParseResult}'s
 * `nodes`, `nodeAround` or `locatedAt`.
 *
 * Only nodes with beads of their own are located. A node the parser made up,
 * such as the implied 2 of a square root, has no located node.
 */
export interface LocatedNode<N extends Node = Node> {
  /** The node itself. */
  node: N;
  /**
   * The tree the node is in: the complete result,
   * or the result of the fragment it's in.
   */
  root: Node;
  /** The structs path from `root` to the node. */
  path: StructsPathStep[];
  /** The beads the node was parsed from. */
  range: NodeRange;
  /**
   * The nearest located node this one is inside,
   * or `undefined` for a root. A node without beads of its own is skipped
   * over, so the parent may be further up the tree than the node's direct
   * parent.
   */
  parent: LocatedNode | undefined;
  /**
   * The beads that belong to this node and none of
   * the nodes inside it, such as the `+` in `a+b` or the `d`s of `dy/dx`.
   * Brackets around the node are never included. A bead with a node in one
   * of its slots isn't included either, but beads in its slots that no node
   * claims are.
   */
  readonly own: BeadGroup;
  /**
   * The brackets around the node, such as both
   * parentheses of `(a+b)`. Empty when the node isn't in brackets.
   */
  readonly brackets: BeadGroup;
  /**
   * What binds this symbol, if anything. A binder
   * is a lambda, a limit, a sum or product over an index, a definite integral, a set-builder or a function
   * definition, as structs sees them, and the innermost binder of the
   * symbol's name wins. The answer is the same where the symbol is bound and
   * where it's used, as for both `x`s in `f(x) = x²`. Returns `undefined` for a free symbol or a node
   * that isn't a symbol.
   */
  boundBy(): SymbolBinding | undefined;
}

/**
 * The binder of a symbol and which of its symbols
 * it is, as {@link LocatedNode}'s `boundBy` returns it.
 */
export interface SymbolBinding {
  /**
   * The located binder. When the binder has no
   * beads of its own, this is the nearest located node around it instead.
   */
  binder: LocatedNode;
  /**
   * The symbol's index among the symbols the
   * binder binds, such as `1` for `y` in a lambda of `x` and `y`.
   */
  index: number;
}

/**
 * The result of {@link parseStructs}: the struct
 * when the whole strand parsed, or the issues and fragments when it didn't,
 * along with ways to find which beads each node came from.
 */
export interface StructsParseResult {
  /**
   * The struct the whole strand parsed to, or
   * `undefined` when it didn't parse.
   */
  readonly result: Node | undefined;
  /**
   * The problems that kept the strand from
   * parsing. Empty when there's a `result`.
   */
  readonly issues: readonly StructsIssue[];
  /**
   * The parts that parsed on their own when the
   * whole strand didn't. Empty when there's a `result`.
   */
  readonly fragments: readonly StructsFragment[];
  /**
   * The brackets that go together, wherever they
   * are in the contents, the innermost before those around them. They're
   * pairs whether or not what's between them parses, so `(1+)` has one, and
   * so does `(½)` in a bead the grammar doesn't understand. No two pairs
   * share a bead or cross. A bracket with no partner isn't in one.
   */
  readonly pairs: readonly BeadPair[];
  /**
   * The beads the node at `path` in `root` was
   * parsed from, or `undefined` when there's no node at that path. `root`
   * is the complete result by default, or a fragment's result. A node
   * without beads of its own, such as a square root's implied 2, gets the
   * range of the node around it. A node that appears at two paths, such as
   * `π` in `π+π`, has a range at each.
   */
  rangeAt(path: readonly StructsPathStep[], root?: Node): NodeRange | undefined;
  /**
   * The located node at `path` in `root`, or
   * `undefined` when there's no node there or it has no beads of its own.
   * `root` is the complete result by default, or a fragment's result.
   */
  locatedAt(
    path: readonly StructsPathStep[],
    root?: Node,
  ): LocatedNode | undefined;
  /**
   * The smallest located node around a position,
   * such as the node under the caret. A node is around a position when the
   * position is inside its range, at either end of it, or in a slot of one
   * of its beads. It looks in the complete result, or when there isn't one,
   * in the first fragment with such a node.
   *
   * When two nodes side by side both touch the position, the one before it
   * is chosen. A node in a slot is chosen over the node that holds the
   * slot's bead, as the exponent of `x₁²` is over `x₁`. The function in a
   * call can be chosen, as `sin` in `sin x` can. Returns `undefined` for a
   * position that isn't in the contents.
   */
  nodeAround(position: Position): LocatedNode | undefined;
  /**
   * Every located node, in the complete result or
   * else in every fragment, or only those of `kind` when it's given. A node
   * comes before the nodes inside it, and siblings come in reading order,
   * except that nodes in different slots of one bead keep the order structs'
   * `children` gives them.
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
   * const symbols = parsed.nodes("symbol"); // the located x and y
   * ```
   */
  nodes(): LocatedNode[];
  nodes<K extends NodeKind>(kind: K): LocatedNode<NodeOf<K>>[];
}

/**
 * Parses a strand into a struct with a grammar's
 * parselets. `context` says what symbols mean, such as which names are
 * functions, and every parselet receives it. Problems in the strand are
 * reported as issues in the result; this never throws because of what the
 * strand contains.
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
 * // → [{ kind: "missingOperand", … }]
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
