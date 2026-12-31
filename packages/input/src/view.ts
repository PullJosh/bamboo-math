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
 * A `PluginView` tells a plugin what an input looks like right now: the math,
 * what it means, where the caret is, and whether the input has focus. Bamboo
 * passes one to a plugin's `overlays` function, which draws things over the
 * math, and its `semanticStyles` function, which styles math by its meaning.
 * See {@link MathPlugin} for both.
 *
 * Bamboo calls those functions each time it draws the input, so work everything
 * out from the view you're given. While the user is dragging something, `state`
 * is the math as the drag has it so far.
 *
 * The view doesn't say where the pointer is. To change how something looks when
 * it's hovered, use the `data-hovered` attribute in your stylesheet.
 */
export interface PluginView {
  /** The math, the selection and the undo history, as they're being drawn. */
  readonly state: InputState;
  /**
   * What the math means. `parsed.result` is a struct, an object such as "x plus
   * 1", or `undefined` when the math is incomplete. `parsed` itself is
   * `undefined` only when the input has no grammar. The work is done the first
   * time you read this.
   */
  readonly parsed: StructsParseResult | undefined;
  /**
   * What the names in the math stand for, such as which ones are functions, as
   * the app gave it to the input. `undefined` when it gave none.
   */
  readonly structsContext: Context | undefined;
  /**
   * All of the input's features combined, such as its bead types and grammar.
   */
  readonly config: InputConfig;
  /** The user's current preferences, such as how much a screen reader says. */
  readonly preferences: Readonly<Preferences>;
  /**
   * Whether the input has focus, or something in it does, such as a menu a
   * plugin opened. It's always `false` while the user is editing the math as
   * text, such as LaTeX, because the caret isn't in the drawn math.
   */
  readonly focused: boolean;
  // ADR 0037.
  /**
   * Whether the user can't change the math, because the input is read-only or
   * disabled. The input refuses edits made by clicking or dragging an overlay
   * then, so don't draw one that's only for editing, such as a resize handle.
   */
  readonly readOnly: boolean;
  // ADR 0038.
  /**
   * Whether the input is disabled, so the user can't focus it, select in it or
   * change it. `readOnly` is `true` then too.
   */
  readonly disabled: boolean;
  /**
   * What the user is dragging, if it's an overlay from any plugin, or
   * `undefined` when nothing is being dragged. Use it to draw an overlay
   * differently during a drag.
   */
  readonly drag: OverlayDrag | undefined;
}

/**
 * A `BeadAnchor` points at one item of the math, such as a character or a whole
 * fraction. Plugins use it to say what to draw an overlay on or style, as the
 * `at` of an {@link Overlay} or {@link SemanticStyle}.
 *
 * Bamboo calls each item a bead, and a list of them a strand. The main line of
 * math is one strand, and each numerator, exponent and so on is a smaller one
 * inside it. So it takes two parts to find a bead: the path to its strand, and
 * its place in that strand.
 *
 * @example
 * ```ts
 * import type { BeadAnchor } from "@bamboo-math/input";
 *
 * // The first item of the math.
 * const first: BeadAnchor = { path: [], index: 0 };
 *
 * // If that's a fraction, the first item of its numerator.
 * const inNumerator: BeadAnchor = {
 *   path: [{ bead: 0, slot: "numerator" }],
 *   index: 0,
 * };
 * ```
 */
export interface BeadAnchor {
  /**
   * The way to the strand the bead is in, starting from the main line of math.
   * Each step names a bead and one of its slots (places that hold math). Empty
   * for the main line itself.
   */
  path: readonly PathStep[];
  /** The bead's place in its strand, counting from 0. */
  index: number;
}

/**
 * A `RangeAnchor` points at several neighboring items of the math, such as the
 * three characters of `sin`. Plugins use it to say what to draw an overlay on
 * or style, as the `at` of an {@link Overlay} or {@link SemanticStyle}. For a
 * single item, a {@link BeadAnchor} is simpler.
 *
 * Bamboo calls each item a bead, and a list of them a strand. All the beads
 * have to be in the same strand, such as the main line of math or one
 * numerator. `start` and `end` are gaps, the places between beads where a caret
 * can go. They're counted like the arguments of an array's `slice`.
 *
 * @example
 * ```ts
 * import type { RangeAnchor } from "@bamboo-math/input";
 *
 * // The first three items of the math, such as the "sin" of "sin x".
 * const name: RangeAnchor = { path: [], start: 0, end: 3 };
 * ```
 */
export interface RangeAnchor {
  /**
   * The way to the strand the beads are in, starting from the main line of
   * math. Each step names a bead and one of its slots (places that hold math),
   * such as `{ bead: 0, slot: "numerator" }`. Empty for the main line itself.
   */
  path: readonly PathStep[];
  /**
   * The gap before the first bead, which is the same number as that bead's
   * index.
   */
  start: number;
  /** The gap after the last bead, which is one more than that bead's index. */
  end: number;
}

/**
 * Says which part of the math an {@link Overlay} covers or a
 * {@link SemanticStyle} applies to. It's always one or more neighboring items
 * (beads) in the same line of math. You can give it in three ways:
 *
 * - A piece of the parsed math, such as a number that you found in
 *   `view.parsed`. This covers everything it was typed with, and is the easiest
 *   when you're going by what the math means.
 * - A {@link BeadAnchor}, for one bead.
 * - A {@link RangeAnchor}, for several in a row.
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
