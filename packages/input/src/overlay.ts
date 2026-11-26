import type { Attributes } from "./renderer.js";
import type { Transaction } from "./transaction.js";
import type { BeadRun, PluginView } from "./view.js";

// Overlays: what plugins draw over the math, covering a bead or a strand
// range, with pointer targets that click or drag to edit the contents (ADR
// 0032). Plain data with handlers in it. Whatever owns the DOM measures and
// draws them, and runs the handlers in transactions.

/** A rectangle on the page, in client coordinates. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * A drag under way, as plugins see it: the plugin whose pointer target is
 * being dragged, the `key` of the overlay it's in, and how far the pointer
 * has moved since the press, in CSS pixels.
 */
export interface OverlayDrag {
  plugin: string;
  key: string | undefined;
  dx: number;
  dy: number;
}

/**
 * Part of an overlay: an element, by default a `span`, with its attributes
 * and children. A part with `click` or `drag` is a pointer target, which takes
 * the pointer; every other part lets it through to the math beneath.
 */
export interface OverlayPart {
  tag?: string;
  class?: string;
  attributes?: Attributes;
  children?: readonly (string | OverlayPart)[];
  /**
   * Whether to draw the part above the page, so the input's edges don't clip
   * it, as a native tooltip isn't. It's still placed against its overlay's
   * box, as its CSS says, even where the box is scrolled out of the input's
   * view.
   */
  float?: boolean;
  /**
   * Called in a transaction when the pointer target is clicked: released
   * before a drag begins, or at all when it has no `drag`. A click that takes
   * no action goes through to the math beneath, placing the caret as any
   * click does.
   */
  click?: (tx: Transaction, click: PointerClick) => void;
  /** Makes the part a pointer target that drags (see `DragHandler`). */
  drag?: DragHandler;
}

/**
 * Something a plugin draws over the math: a box over the bead or strand range
 * it's `at`, holding its parts. The box itself is a part too, so it can be a
 * pointer target. `key` names the overlay to the drag it's in (see
 * `OverlayDrag`), and keeps its elements from one draw to the next.
 */
export interface Overlay extends OverlayPart {
  at: BeadRun;
  key?: string;
}

/**
 * How a pointer target drags. The whole drag is one transaction: on every
 * move the draft is thrown away and `move` is called again on the state from
 * when the drag began, with how far the pointer has gone since (ADR 0032).
 * So a position found when the overlay was made stays right for the whole
 * drag. Releasing commits the last move, as one undo step announced once;
 * Escape cancels the drag.
 */
export interface DragHandler {
  /**
   * How far, in CSS pixels, the pointer moves before the press becomes a
   * drag. Released before then, it's a click. By default, 3; with 0, every
   * press drags, and the target never clicks.
   */
  threshold?: number;
  /**
   * Whether to hide the pointer while dragging, locking it where it is so it
   * comes back there and never stops at the screen's edge. Where the page
   * can't lock it, the input hides it instead, and the drag still gets the
   * same `dx` and `dy`.
   */
  lockPointer?: boolean;
  /**
   * Takes the drag's actions on the state from when it began. Called again
   * whenever the pointer moves or a modifier is pressed or released. An
   * announcement it makes is said only if its move is the one released.
   */
  move(tx: Transaction, drag: DragMove): void;
}

/** The modifiers held, as a key press has them. */
export interface PointerModifiers {
  shift: boolean;
  ctrl: boolean;
  alt: boolean;
  meta: boolean;
}

/**
 * Where a drag is: how far the pointer has moved since the press, in CSS
 * pixels, the box the overlay covered at the press, whether the pointer is
 * locked, and the modifiers held now.
 */
export interface DragMove extends PointerModifiers {
  dx: number;
  dy: number;
  box: Box;
  locked: boolean;
}

/**
 * A click on a pointer target: the box its overlay covers, how many clicks
 * in a row this is, and the modifiers held.
 */
export interface PointerClick extends PointerModifiers {
  box: Box;
  count: number;
}

/** A plugin's overlays, as a config holds them. */
export interface OverlaySource {
  plugin: string;
  overlays: (view: PluginView) => readonly Overlay[];
}
