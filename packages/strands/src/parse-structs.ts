import {
  parse,
  type Issue,
  type IssueKind,
  type SourceMapEntry,
  type SourceRange,
} from "@math-libraries/parse";
import {
  binderOf,
  children,
  equals,
  nodeAt,
  type Context,
  type Node,
  type NodeKind,
  type NodeOf,
  type PathStep as StructsPathStep,
} from "@math-libraries/structs";
import type { StructsParselet } from "./parselets/shared.js";
import {
  checkPosition,
  samePath,
  sharedDepth,
  strandAt,
  type PathStep,
  type Position,
  type SlotAddress,
} from "./position.js";
import type { SlotArrayItem } from "./layout.js";
import type { Bead, Strand } from "./strand.js";

/**
 * The beads something was parsed from, in the positions a selection uses: a
 * start and an end in the same strand. Selecting from `start` to `end`
 * selects exactly those beads.
 */
export interface PositionRange {
  start: Position;
  end: Position;
}

/**
 * The beads a node in a parse result was parsed from, and, when it's written
 * in brackets, the beads inside them: `x`, `(x)` and `((x))` are one node, and
 * `inner` is how anything points at `x` alone.
 */
export interface NodeRange extends PositionRange {
  inner?: PositionRange;
}

/** Something in the beads that keeps them from parsing. */
export interface StructsIssue {
  /** Such as `empty`, `missingOperand` or `unsupported`. */
  kind: IssueKind;
  range: PositionRange;
  /**
   * For an `unsupported` issue whose range is one bead other than a char,
   * the name of that bead's type, such as `sum`: which kind of bead wasn't
   * understood.
   */
  beadType?: string;
}

/** A piece of the beads that parsed even though the whole didn't. */
export interface StructsFragment {
  result: Node;
  range: PositionRange;
}

/**
 * Some of a node's beads, which can have gaps between them: runs of beads,
 * each in one strand, in reading order.
 */
export interface BeadGroup {
  readonly runs: readonly PositionRange[];
}

/**
 * A node in a parse result, with the root it's in (the complete result, or a
 * fragment's result), its structs path from that root, its range, and the
 * node it's in. Only a node with beads of its own is located.
 */
export interface LocatedNode<N extends Node = Node> {
  node: N;
  root: Node;
  path: StructsPathStep[];
  range: NodeRange;
  /**
   * The nearest located node this one is in, or nothing for a root. A node
   * with no beads of its own is skipped, so a node inside it has the node
   * around it as its parent.
   */
  parent: LocatedNode | undefined;
  /**
   * The beads in the node's range, inside its brackets, that none of the
   * nodes in it are from, such as the `+` in `a+b` or the `d`s of `dy/dx`.
   * Never its brackets. A bead with a node in one of its slots isn't one of
   * them, but the beads in its slots that no node is from are.
   */
  readonly own: BeadGroup;
  /**
   * The beads between the node's range and the range inside its brackets,
   * such as both parens of `(a+b)`: none when it isn't in brackets.
   */
  readonly brackets: BeadGroup;
  /**
   * For a symbol bound by a binder (a lambda, a limit, a set-builder or a
   * function definition, as structs' `binderOf` sees them), the binder and
   * the symbol's index among the symbols it binds, both where the symbol is
   * bound and where it's used. The innermost binder of a symbol's name wins.
   * Nothing for a free symbol, or for a node that isn't a symbol.
   */
  boundBy(): SymbolBinding | undefined;
}

/** What binds a symbol: see `LocatedNode.boundBy`. */
export interface SymbolBinding {
  /**
   * The binder, located. Were it to have no beads of its own, the nearest
   * located node around it.
   */
  binder: LocatedNode;
  /** The symbol's index among the symbols the binder binds. */
  index: number;
}

/** What `parseStructs` returns. */
export interface StructsParseResult {
  /** The struct, only when everything parsed. */
  readonly result: Node | undefined;
  /** What kept the beads from parsing: none when there's a result. */
  readonly issues: readonly StructsIssue[];
  /** The pieces that parsed when the whole didn't. */
  readonly fragments: readonly StructsFragment[];
  /**
   * The beads the node at a structs path in `root` was parsed from, or
   * nothing if there's no node there. `root` is the complete result (the
   * default) or a fragment's result. A node built without beads of its own,
   * such as a square root's 2, is from the beads of the node around it. A
   * node that appears at two paths, such as π in `π+π`, has a range at each.
   */
  rangeAt(path: readonly StructsPathStep[], root?: Node): NodeRange | undefined;
  /**
   * The smallest node whose beads are around a position, in the complete
   * result, or when there's none, in the first fragment that has one: the
   * position is inside the node's range or at either end of it, or in a slot
   * of one of its beads. Where two nodes side by side both touch the
   * position, the one before it wins, and a node in a slot wins over one
   * that has only the slot's bead, as the exponent of `x₁²` does over `x₁`.
   * The function in a call can be the answer, as `sin` in `sin x` is. A node
   * with no beads of its own is never the answer, and nothing is around a
   * position not in the contents.
   */
  nodeAround(position: Position): LocatedNode | undefined;
  /**
   * Every node with beads of its own, depth-first in reading order (a node
   * before the nodes in it), in the complete result, or else in every
   * fragment. With a kind, only the nodes of that kind. A node with no beads
   * of its own, such as a square root's 2, is left out. Nodes in different
   * slots of one bead keep their order as structs' `children` gives it.
   */
  nodes(): LocatedNode[];
  nodes<K extends NodeKind>(kind: K): LocatedNode<NodeOf<K>>[];
}

/**
 * Parses a strand into a struct with the given parselets, passing `context`
 * (what symbols mean) to every one of them. Never throws for anything in the
 * strand.
 */
export function parseStructs(
  strand: Strand,
  parselets: readonly StructsParselet[],
  context: Context,
): StructsParseResult {
  const parsed = parse(strand, parselets, context);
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
    nodes(kind?: NodeKind) {
      const { list } = located();
      return kind === undefined
        ? [...list]
        : list.filter((n) => n.node.kind === kind);
    },
  } as StructsParseResult;
}

/**
 * The structs path of the binder of the symbol at `path` in `root`, and the
 * symbol's index among the symbols it binds, or nothing if it's free or not
 * a symbol. Each binder the path goes through binds the symbol if the path
 * goes on to one of its bound symbols, or into its body to a symbol equal
 * to one of them, and the innermost such binder wins.
 */
function bindingAt(
  root: Node,
  path: readonly StructsPathStep[],
): { binder: StructsPathStep[]; index: number } | undefined {
  const symbol = nodeAt(root, path);
  if (symbol?.kind !== "symbol") return undefined;
  let found: { binder: StructsPathStep[]; index: number } | undefined;
  for (let depth = 0; depth < path.length; depth++) {
    const node = nodeAt(root, path.slice(0, depth));
    const binder = node && binderOf(node);
    if (!binder) continue;
    const rest = path.slice(depth);
    const at = binder.bound.findIndex(([, steps]) => startsWith(rest, steps));
    if (at >= 0) {
      // The symbol it binds there, or a symbol in that one's subscript,
      // which only the binders around this one can bind.
      if (rest.length === binder.bound[at]![1].length) {
        found = { binder: path.slice(0, depth), index: at };
      }
      continue;
    }
    if (!binder.body.some(([, steps]) => startsWith(rest, steps))) continue;
    const index = binder.bound.findIndex(([bound]) => equals(bound, symbol));
    if (index < 0) continue;
    found = { binder: path.slice(0, depth), index };
  }
  return found;
}

/** Whether `path` starts with the steps of `prefix`. */
const startsWith = (
  path: readonly StructsPathStep[],
  prefix: readonly StructsPathStep[],
) =>
  prefix.length <= path.length && prefix.every((step, i) => step === path[i]);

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
