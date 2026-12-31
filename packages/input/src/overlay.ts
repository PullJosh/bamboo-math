import type { Attributes } from "./renderer.js";
import type { Transaction } from "./transaction.js";
import type { BeadRun, PluginView } from "./view.js";

// Overlays: what plugins draw over the math, covering a bead or a strand
// range, with pointer targets that click or drag to edit the contents (ADR
// 0032). Plain data with handlers in it. Whatever owns the DOM measures and
// draws them, and runs the handlers in transactions.

/**
 * A rectangle on the page in client coordinates,
 * the same coordinates `getBoundingClientRect` uses.
 */
export interface Box {
  /** The left edge, in CSS pixels. */
  left: number;
  /** The top edge, in CSS pixels. */
  top: number;
  /** The right edge, in CSS pixels. */
  right: number;
  /** The bottom edge, in CSS pixels. */
  bottom: number;
}

/**
 * A drag in progress, as {@link PluginView.drag}
 * shows it to plugins, so an overlay can draw itself differently while it's
 * dragged.
 */
export interface OverlayDrag {
  /** The name of the plugin whose overlay is dragged. */
  plugin: string;
  /**
   * The dragged overlay's `key`, or `undefined` if
   * it has none.
   */
  key: string | undefined;
  /**
   * How far the pointer has moved right since the
   * press, in CSS pixels.
   */
  dx: number;
  /**
   * How far the pointer has moved down since the
   * press, in CSS pixels.
   */
  dy: number;
}

/**
 * Describes one HTML element inside an {@link Overlay}, which is something a
 * plugin draws on top of the math. An overlay can contain several of these,
 * such as a handle with a label beside it.
 *
 * A part with `click` or `drag` responds to the pointer. Clicks on any other
 * part go through to the math beneath it, as if the part weren't there.
 */
export interface OverlayPart {
  /** The element's tag name. Defaults to `"span"`. */
  tag?: string;
  /** The element's CSS class. */
  class?: string;
  /** Any other attributes for the element, such as `title`. */
  attributes?: Attributes;
  /** What's inside the element: text, or more parts like this one. */
  children?: readonly (string | OverlayPart)[];
  /**
   * Whether to draw the part above everything else on the page, so that it
   * isn't cut off at the input's edges. Use it for something like a label or a
   * tooltip that sticks out of the input. You still position it with CSS,
   * relative to the overlay's box, and it stays visible even when that box is
   * scrolled out of view.
   */
  float?: boolean;
  /**
   * Called when the user clicks the part. Change the input's contents with the
   * {@link Transaction} it receives, `tx`. The second argument describes the
   * click: `count` is 2 for a double-click, `shift`, `ctrl`, `alt` and `meta`
   * say which keys are held, and `box` is where the overlay is on the page.
   *
   * If your function does nothing with `tx`, the click goes through to the math
   * and places the caret as usual. A part with both `click` and `drag` is
   * clicked when the user lets go before moving far enough to start a drag.
   */
  click?: (tx: Transaction, click: PointerClick) => void;
  /**
   * Makes the part draggable. Give it an object with a `move(tx, drag)`
   * function, which is called each time the pointer moves. Change the contents
   * with `tx`, based on how far the pointer has moved in total: `drag.dx`
   * pixels right and `drag.dy` pixels down. `drag` also has the overlay's `box`
   * from when the drag began, and which of `shift`, `ctrl`, `alt` and `meta`
   * are held.
   *
   * Every call starts again from the contents as they were before the drag, so
   * you never have to undo your last change. When the user lets go, the last
   * change is kept as a single undo step. Escape cancels the drag.
   */
  drag?: DragHandler;
}

/**
 * An `Overlay` is something a plugin draws on top of the math in an input, such
 * as a handle for resizing a matrix or a highlight over a number. Users can
 * click it or drag it, if you want them to.
 *
 * Each overlay is a box that exactly covers part of the math, given by `at`.
 * Style the box itself with `class`, or put other elements in it with
 * `children`. To show overlays in an input, return them from the `overlays`
 * function of a plugin made with {@link definePlugin}.
 *
 * To change the look of an overlay while the pointer is over it, match
 * `[data-hovered]` in your CSS. During a drag, it has `data-dragging`.
 *
 * @example
 * ```ts
 * import { definePlugin, type Overlay } from "@bamboo-math/input";
 * import { bead, char } from "@bamboo-math/strands";
 *
 * // Clicking a `<` turns it into `≤`. From the keyboard, typing `<=` does.
 * const orEqual = definePlugin("acme/or-equal", () => ({
 *   overlays: ({ state, readOnly }) => {
 *     if (readOnly) return [];
 *     return state.root.flatMap((item, index): Overlay[] => {
 *       if (item.type !== "char" || item.properties.value !== "<") return [];
 *       return [
 *         {
 *           at: { path: [], index },
 *           class: "acme-or-equal",
 *           click: (tx) =>
 *             tx.replaceRange({ path: [], start: index, end: index + 1 }, [
 *               bead(char, { value: "≤" }),
 *             ]),
 *         },
 *       ];
 *     });
 *   },
 * }));
 * ```
 */
export interface Overlay extends OverlayPart {
  /**
   * Which part of the math the overlay covers. See {@link BeadRun} for the ways
   * to give it.
   */
  at: BeadRun;
  /**
   * A name for this overlay, different from the plugin's others. Give one if
   * the plugin draws several overlays, or if they can be dragged. It lets the
   * input recognize the same overlay each time it draws, and tells your plugin
   * which one is being dragged, in {@link PluginView.drag}.
   */
  key?: string;
}

// ADR 0032.
/**
 * Makes an {@link OverlayPart} draggable.
 *
 * The whole drag is one transaction and one undo step. Each time the pointer
 * moves, the previous move's edit is discarded and `move` is called again on
 * the state from before the drag, with the total distance moved. A position
 * worked out when the overlay was made therefore stays valid for the whole
 * drag. Releasing keeps the last move's edit; Escape cancels the drag.
 */
export interface DragHandler {
  /**
   * How many pixels the pointer must move before a press becomes a drag. If the
   * user lets go sooner, it's a click. Defaults to 3. With 0, every press is a
   * drag, and `click` is never called.
   */
  threshold?: number;
  /**
   * Whether to hide the pointer and hold it in place during the drag. The user
   * can then keep dragging past the edge of the screen, and the pointer comes
   * back where it started. If the browser can't hold the pointer, it's only
   * hidden. Defaults to `false`.
   */
  lockPointer?: boolean;
  /**
   * Takes the drag's actions on the state from
   * before the drag. Called again whenever the pointer moves or a modifier is
   * pressed or released. An announcement it makes is said only for the move
   * that's released.
   */
  move(tx: Transaction, drag: DragMove): void;
}

/**
 * The modifier keys held during a pointer gesture.
 */
export interface PointerModifiers {
  /** Whether Shift is held. */
  shift: boolean;
  /** Whether Ctrl is held. */
  ctrl: boolean;
  /** Whether Alt (Option on a Mac) is held. */
  alt: boolean;
  /**
   * Whether Meta is held: Cmd on a Mac, the Windows
   * key elsewhere.
   */
  meta: boolean;
}

/**
 * Where a drag has got to, as passed to
 * {@link DragHandler.move}, with the modifiers held now.
 */
export interface DragMove extends PointerModifiers {
  /**
   * How far the pointer has moved right since the
   * press, in CSS pixels.
   */
  dx: number;
  /**
   * How far the pointer has moved down since the
   * press, in CSS pixels.
   */
  dy: number;
  /** The overlay's box at the moment of the press. */
  box: Box;
  /** Whether the pointer is locked. */
  locked: boolean;
}

/**
 * A click on an {@link OverlayPart}, as passed to
 * its `click`, with the modifiers held.
 */
export interface PointerClick extends PointerModifiers {
  /** The box of the overlay the part is in. */
  box: Box;
  /**
   * How many clicks in a row this is: 1 for a
   * single click, 2 for a double-click.
   */
  count: number;
}

/**
 * One plugin's overlays, as {@link InputConfig}
 * holds them.
 */
export interface OverlaySource {
  /** The plugin's name. */
  plugin: string;
  /**
   * Works out the plugin's overlays from the
   * current view of the input.
   */
  overlays: (view: PluginView) => readonly Overlay[];
}
