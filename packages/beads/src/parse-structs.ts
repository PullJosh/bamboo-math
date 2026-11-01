import { parse, type IssueKind, type SourceRange } from "@math-libraries/parse";
import {
  children,
  visit,
  type Context,
  type Node,
  type PathStep as StructsPathStep,
} from "@math-libraries/structs";
import type { StructsParselet } from "./parselets.js";
import { samePath, type PathStep, type Position } from "./position.js";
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
   * nothing if there's no node there.
   */
  rangeAt(path: readonly StructsPathStep[]): PositionRange | undefined;
  /**
   * The smallest node in the result whose beads are around a position: the
   * position is inside the node's range or at either end of it. Where two
   * nodes side by side both touch the position, the one before it wins.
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

  // The source map: every node's range, keyed by its structs path.
  const ranges = new Map<string, PositionRange>();
  if (result !== undefined) {
    visit(result, (node, path) => {
      const range = parsed.rangeOf(node);
      if (range) ranges.set(pathKey(path), toPositionRange(range));
    });
  }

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
      if (result === undefined) return undefined;
      const around = (path: StructsPathStep[]) => {
        const range = ranges.get(pathKey(path));
        return range !== undefined && isAround(range, position);
      };
      if (!around([])) return undefined;
      let found: LocatedNode = { node: result, path: [] };
      descend: for (;;) {
        for (const [child, steps] of children(found.node)) {
          const path = [...found.path, ...steps];
          if (around(path)) {
            found = { node: child, path };
            continue descend;
          }
        }
        return found;
      }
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

/** Whether a position is inside a range or at either end of it. */
function isAround(range: PositionRange, position: Position): boolean {
  // TODO(#156): a position in a slot of one of the range's beads.
  return (
    samePath(range.start.path, position.path) &&
    range.start.gap <= position.gap &&
    position.gap <= range.end.gap
  );
}
