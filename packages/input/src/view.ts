import type { Context } from "@math-libraries/structs";
import type {
  LocatedNode,
  PathStep,
  PositionRange,
  StructsParseResult,
} from "@math-libraries/strands";
import type { InputConfig } from "./config.js";
import type { OverlayDrag } from "./overlay.js";
import type { Preferences } from "./preferences.js";
import type { InputState } from "./state.js";

// What plugins' overlays (ADR 0032) and semantic styles (ADR 0035) are
// worked out from, and the beads they're at.

/**
 * What a plugin's overlays and semantic styles are worked out from: the state
 * as it's drawn, the draft during a drag, and what's around it. Pointer hover
 * isn't in it: that's `data-hovered`, for the plugin's stylesheet.
 */
export interface PluginView {
  readonly state: InputState;
  /**
   * The contents parsed with the input's grammar, or `undefined` when it has
   * none. Parsed when first read.
   */
  readonly parsed: StructsParseResult | undefined;
  /**
   * What symbols mean for the grammar, such as which names are functions and
   * which symbols are indexed, as the contents were parsed with it, or
   * `undefined` when the input has none.
   */
  readonly structsContext: Context | undefined;
  readonly config: InputConfig;
  readonly preferences: Readonly<Preferences>;
  /** Whether the input has focus. */
  readonly focused: boolean;
  /** The drag under way on a pointer target, if any. */
  readonly drag: OverlayDrag | undefined;
}

/** A bead: the strand holding it, and its index there. */
export interface BeadAnchor {
  path: readonly PathStep[];
  index: number;
}

/** A strand range, from gap `start` to gap `end`. */
export interface RangeAnchor {
  path: readonly PathStep[];
  start: number;
  end: number;
}

/**
 * The beads an overlay or a semantic style is at: a node from the parse (all
 * of its beads), one bead, or a strand range. Always one run of beads in one
 * strand.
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
 * A strand range given as positions, such as a located node's range or one
 * of a bead group's runs, as an anchor.
 */
export function rangeAnchorOf({ start, end }: PositionRange): RangeAnchor {
  return { path: start.path, start: start.gap, end: end.gap };
}

/**
 * The pairs of brackets written around a node, as `((x))` has two, outermost
 * first, each its opening bead and its closing bead. They pair from the
 * inside out, so a bracket with no partner on the other side pairs with
 * nothing.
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
