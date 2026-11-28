import type { Attributes } from "./renderer.js";
import type { Transaction } from "./transaction.js";
import type { BeadRun, PluginView } from "./view.js";

// Overlays: what plugins draw over the math, covering a bead or a strand
// range, with pointer targets that click or drag to edit the contents (ADR
// 0032). Plain data with handlers in it. Whatever owns the DOM measures and
// draws them, and runs the handlers in transactions.

/**
 * AI-GENERATED DESCRIPTION: A rectangle on the page in client coordinates,
 * the same coordinates `getBoundingClientRect` uses.
 */
export interface Box {
  /** AI-GENERATED DESCRIPTION: The left edge, in CSS pixels. */
  left: number;
  /** AI-GENERATED DESCRIPTION: The top edge, in CSS pixels. */
  top: number;
  /** AI-GENERATED DESCRIPTION: The right edge, in CSS pixels. */
  right: number;
  /** AI-GENERATED DESCRIPTION: The bottom edge, in CSS pixels. */
  bottom: number;
}

/**
 * AI-GENERATED DESCRIPTION: A drag in progress, as {@link PluginView.drag}
 * shows it to plugins, so an overlay can draw itself differently while it's
 * dragged.
 */
export interface OverlayDrag {
  /** AI-GENERATED DESCRIPTION: The name of the plugin whose overlay is dragged. */
  plugin: string;
  /**
   * AI-GENERATED DESCRIPTION: The dragged overlay's `key`, or `undefined` if
   * it has none.
   */
  key: string | undefined;
  /**
   * AI-GENERATED DESCRIPTION: How far the pointer has moved right since the
   * press, in CSS pixels.
   */
  dx: number;
  /**
   * AI-GENERATED DESCRIPTION: How far the pointer has moved down since the
   * press, in CSS pixels.
   */
  dy: number;
}

/**
 * AI-GENERATED DESCRIPTION: One element of an {@link Overlay}, with its
 * children.
 *
 * A part with `click` or `drag` is a pointer target and takes pointer
 * presses. Every other part lets them through to the math beneath it.
 */
export interface OverlayPart {
  /** AI-GENERATED DESCRIPTION: The element's tag name. Defaults to `"span"`. */
  tag?: string;
  /** AI-GENERATED DESCRIPTION: The element's class. */
  class?: string;
  /** AI-GENERATED DESCRIPTION: The element's other attributes. */
  attributes?: Attributes;
  /** AI-GENERATED DESCRIPTION: The element's children: text or more parts. */
  children?: readonly (string | OverlayPart)[];
  /**
   * AI-GENERATED DESCRIPTION: Whether to draw the part above the page, so the
   * input's edges don't clip it, as for a size label shown while a matrix is
   * resized. It's still positioned against its overlay's box by its CSS,
   * even when that box is scrolled out of the input's view.
   */
  float?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Called in a transaction when the part is
   * clicked. With a `drag` too, a press released before it starts dragging is
   * a click. A click that takes no action passes through to the math beneath
   * and places the caret as usual.
   */
  click?: (tx: Transaction, click: PointerClick) => void;
  /** AI-GENERATED DESCRIPTION: Makes the part draggable. */
  drag?: DragHandler;
}

/**
 * AI-GENERATED DESCRIPTION: Something a plugin draws over the math, covering
 * the bead or beads it's `at`, such as a matrix's resize handle.
 *
 * The overlay is itself an {@link OverlayPart}: a box the size of what it
 * covers, holding its parts. A plugin returns its overlays from the
 * `overlays` function of its definition, worked out afresh from each
 * {@link PluginView}.
 */
export interface Overlay extends OverlayPart {
  /** AI-GENERATED DESCRIPTION: The beads the overlay covers. */
  at: BeadRun;
  /**
   * AI-GENERATED DESCRIPTION: A name for the overlay. It lets the input keep
   * the overlay's elements from one draw to the next, and tells the plugin
   * which overlay a drag is on through {@link OverlayDrag.key}.
   */
  key?: string;
}

// ADR 0032.
/**
 * AI-GENERATED DESCRIPTION: Makes an {@link OverlayPart} draggable.
 *
 * The whole drag is one transaction and one undo step. Each time the pointer
 * moves, the previous move's edit is discarded and `move` is called again on
 * the state from before the drag, with the total distance moved. A position
 * worked out when the overlay was made therefore stays valid for the whole
 * drag. Releasing keeps the last move's edit; Escape cancels the drag.
 */
export interface DragHandler {
  /**
   * AI-GENERATED DESCRIPTION: How far the pointer must move, in CSS pixels,
   * before a press becomes a drag. A press released sooner is a click.
   * Defaults to 3. With 0, every press drags and the part never clicks.
   */
  threshold?: number;
  /**
   * AI-GENERATED DESCRIPTION: Whether to hide and lock the pointer while
   * dragging, so the drag isn't stopped by the edge of the screen and the
   * pointer comes back where it started. Where the browser can't lock it,
   * the pointer is only hidden and the drag behaves the same.
   */
  lockPointer?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Takes the drag's actions on the state from
   * before the drag. Called again whenever the pointer moves or a modifier is
   * pressed or released. An announcement it makes is said only for the move
   * that's released.
   */
  move(tx: Transaction, drag: DragMove): void;
}

/**
 * AI-GENERATED DESCRIPTION: The modifier keys held during a pointer gesture.
 */
export interface PointerModifiers {
  /** AI-GENERATED DESCRIPTION: Whether Shift is held. */
  shift: boolean;
  /** AI-GENERATED DESCRIPTION: Whether Ctrl is held. */
  ctrl: boolean;
  /** AI-GENERATED DESCRIPTION: Whether Alt (Option on a Mac) is held. */
  alt: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Whether Meta is held: Cmd on a Mac, the Windows
   * key elsewhere.
   */
  meta: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: Where a drag has got to, as passed to
 * {@link DragHandler.move}, with the modifiers held now.
 */
export interface DragMove extends PointerModifiers {
  /**
   * AI-GENERATED DESCRIPTION: How far the pointer has moved right since the
   * press, in CSS pixels.
   */
  dx: number;
  /**
   * AI-GENERATED DESCRIPTION: How far the pointer has moved down since the
   * press, in CSS pixels.
   */
  dy: number;
  /** AI-GENERATED DESCRIPTION: The overlay's box at the moment of the press. */
  box: Box;
  /** AI-GENERATED DESCRIPTION: Whether the pointer is locked. */
  locked: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: A click on an {@link OverlayPart}, as passed to
 * its `click`, with the modifiers held.
 */
export interface PointerClick extends PointerModifiers {
  /** AI-GENERATED DESCRIPTION: The box of the overlay the part is in. */
  box: Box;
  /**
   * AI-GENERATED DESCRIPTION: How many clicks in a row this is: 1 for a
   * single click, 2 for a double-click.
   */
  count: number;
}

/**
 * AI-GENERATED DESCRIPTION: One plugin's overlays, as {@link InputConfig}
 * holds them.
 */
export interface OverlaySource {
  /** AI-GENERATED DESCRIPTION: The plugin's name. */
  plugin: string;
  /**
   * AI-GENERATED DESCRIPTION: Works out the plugin's overlays from the
   * current view of the input.
   */
  overlays: (view: PluginView) => readonly Overlay[];
}
