import { parse, type IssueKind, type SourceRange } from "@math-libraries/parse";
import {
  children,
  type Context,
  type Node,
  type PathStep as StructsPathStep,
} from "@math-libraries/structs";
import type { StructsParselet } from "./parselets.js";
import {
  checkPosition,
  samePath,
  sharedDepth,
  type PathStep,
  type Position,
} from "./position.js";
import type { Strand } from "./strand.js";

/**
 * The beads something was parsed from, in the positions a selection uses: a
 * start and an end in the same strand. Selecting from `start` to `end`
 * selects exactly those beads.
 */
export interface PositionRange {
  start: Position;
  end: Position;
}

/** Something in the beads that keeps them from parsing. */
export interface StructsIssue {
  /** Such as `empty`, `missingOperand` or `unsupported`. */
  kind: IssueKind;
  range: PositionRange;
}

/** A piece of the beads that parsed even though the whole didn't. */
export interface StructsFragment {
  result: Node;
  range: PositionRange;
}

/** A node in a parse result, with its structs path from the result's root. */
export interface LocatedNode {
  node: Node;
  path: StructsPathStep[];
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
   * The beads the node at a structs path in the result was parsed from, or
   * nothing if there's no node there. A node built without beads of its own,
   * such as a square root's 2, is from the beads of the node around it.
   */
  rangeAt(path: readonly StructsPathStep[]): PositionRange | undefined;
  /**
   * The smallest node in the result whose beads are around a position: the
   * position is inside the node's range or at either end of it, or in a slot
   * of one of its beads. Where two nodes side by side both touch the
   * position, the one before it wins. A node with no beads of its own is
   * never the answer, and nothing is around a position not in the contents.
   */
  nodeAround(position: Position): LocatedNode | undefined;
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

  // The source map: every node's range, keyed by its structs path. A node a
  // parselet built inside its result without returning it, such as a square
  // root's 2, has no range of its own and gets the range around it.
  const ranges = new Map<string, PositionRange>();
  /** The paths of the nodes with ranges of their own. */
  const ownRanges = new Set<string>();
  const map = (node: Node, path: StructsPathStep[], outer?: PositionRange) => {
    const own = parsed.rangeOf(node);
    const range = own ? toPositionRange(own) : outer;
    if (range === undefined) return;
    ranges.set(pathKey(path), range);
    if (own) ownRanges.add(pathKey(path));
    for (const [child, steps] of children(node)) {
      map(child, [...path, ...steps], range);
    }
  };
  if (result !== undefined) map(result, []);

  return {
    result,
    issues: parsed.issues.map((issue) => ({
      kind: issue.kind,
      range: toPositionRange(issue.range),
    })),
    fragments: parsed.fragments.map((fragment) => ({
      result: fragment.result,
      range: toPositionRange(fragment.range),
    })),
    rangeAt: (path) => ranges.get(pathKey(path)),
    nodeAround(position) {
      if (result === undefined || !isIn(strand, position)) return undefined;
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
        for (const [child, steps] of children(node)) {
          const found = find(child, [...path, ...steps]);
          if (found) return found;
        }
        return own ? { node, path } : undefined;
      };
      return find(result, []);
    },
  };
}

const pathKey = (path: readonly StructsPathStep[]) => JSON.stringify(path);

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
