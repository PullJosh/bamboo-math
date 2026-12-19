import type { Context } from "@bamboo-math/structs";
import type {
  LocatedNode,
  PathStep,
  PositionRange,
  StructsParseResult,
} from "@bamboo-math/strands";
import type { InputConfig } from "./config.js";
import type { OverlayDrag } from "./overlay.js";
import type { Preferences } from "./preferences.js";
import type { InputState } from "./state.js";

// What plugins' overlays (ADR 0032) and semantic styles (ADR 0035) are
// worked out from, and the beads they're at.

// ADR 0032 (overlays) and ADR 0035 (semantic styles).
/**
 * What a plugin's overlays and stylers are worked
 * out from: the input's state as it's drawn, and what's around it.
 *
 * During a drag, `state` is the drag's current draft. Pointer hover isn't
 * included; style it in the plugin's stylesheet with the `data-hovered`
 * attribute instead.
 */
export interface PluginView {
  /** The state being drawn. */
  readonly state: InputState;
  /**
   * The contents parsed with the input's grammar,
   * or `undefined` when the input has no grammar. Parsed the first time it's
   * read.
   */
  readonly parsed: StructsParseResult | undefined;
  /**
   * The structs context the contents were parsed
   * with, which says what symbols mean, such as which names are functions.
   * `undefined` when the input has none.
   */
  readonly structsContext: Context | undefined;
  /** The input's config. */
  readonly config: InputConfig;
  /** The current user preferences. */
  readonly preferences: Readonly<Preferences>;
  /** Whether the input has focus. */
  readonly focused: boolean;
  // ADR 0037.
  /**
   * Whether the user can't change the input's
   * contents, because it's read-only or disabled. Edits a pointer target
   * makes are refused then, so an overlay that only edits, such as a resize
   * handle, should show nothing.
   */
  readonly readOnly: boolean;
  // ADR 0038.
  /**
   * Whether the input is disabled, so the user
   * can't focus it, select in it or change it. {@link PluginView.readOnly}
   * is `true` too then.
   */
  readonly disabled: boolean;
  /**
   * The drag in progress on any plugin's overlay,
   * or `undefined` when nothing is being dragged.
   */
  readonly drag: OverlayDrag | undefined;
}

/**
 * One bead, given by the path to its strand and its
 * index in that strand.
 */
export interface BeadAnchor {
  /** The path to the strand holding the bead. */
  path: readonly PathStep[];
  /** The bead's index in its strand. */
  index: number;
}

/**
 * A run of beads in one strand, from gap `start` to
 * gap `end`.
 */
export interface RangeAnchor {
  /** The path to the strand. */
  path: readonly PathStep[];
  /** The gap before the first bead of the run. */
  start: number;
  /** The gap after the last bead of the run. */
  end: number;
}

/**
 * The beads an overlay or semantic style is at,
 * always a run of beads in one strand.
 *
 * Give a node from the parse result to cover all of its own beads, a
 * {@link BeadAnchor} for one bead, or a {@link RangeAnchor} for a run.
 */
export type BeadRun = LocatedNode | BeadAnchor | RangeAnchor;

/** The strand range a run of beads covers. */
export function rangeOfRun(at: BeadRun): RangeAnchor {
  if ("node" in at) return rangeAnchorOf(at.range);
  if ("index" in at) {
    return { path: at.path, start: at.index, end: at.index + 1 };
  }
  return at;
}

/**
 * Converts a range given as two positions, such as
 * a located node's `range`, into a {@link RangeAnchor}.
 *
 * Both positions must be in the same strand. The path is taken from `start`.
 */
export function rangeAnchorOf({ start, end }: PositionRange): RangeAnchor {
  return { path: start.path, start: start.gap, end: end.gap };
}

/**
 * Finds the pairs of brackets written around a
 * parsed node, outermost first, each as its opening and closing bead.
 *
 * `((x))` gives two pairs. Brackets pair from the inside out, so an extra
 * bracket on one side with no partner on the other is left out.
 */
export function bracketPairs(n: LocatedNode): [BeadAnchor, BeadAnchor][] {
  const [before, after] = n.brackets.runs;
  if (before === undefined || after === undefined) return [];
  const count = Math.min(
    before.end.gap - before.start.gap,
    after.end.gap - after.start.gap,
  );
  return Array.from({ length: count }, (_, i): [BeadAnchor, BeadAnchor] => {
    const out = count - 1 - i;
    return [
      { path: before.start.path, index: before.end.gap - 1 - out },
      { path: after.start.path, index: after.start.gap + out },
    ];
  });
}
