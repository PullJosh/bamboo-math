import type { OverlayPart } from "../../overlay.js";

// The handles `matrixResizing` can draw in a matrix's corner. A handle is a
// function from a matrix to the overlay part the pointer drags; the plugin
// adds the drag. Each built-in one is named, and drawn by its class in
// `matrix-resizing.css`.

/**
 * Describes the matrix that a custom resize handle is being drawn for. Your
 * {@link MatrixResizeHandle} function receives one of these, and can use it to
 * draw the handle differently for, say, a matrix that's being resized.
 */
export interface MatrixResizeHandleView {
  /** How many rows the matrix has. */
  rows: number;
  /** How many columns the matrix has. */
  cols: number;
  /**
   * Whether the caret is in one of the matrix's cells. When something is
   * selected, this goes by the end of the selection that moves.
   */
  active: boolean;
  /** Whether the user is dragging this handle now. */
  dragging: boolean;
}

/**
 * Draws your own handle for resizing a matrix, in place of the built-in ones.
 * You only need this if none of the {@link matrixResizing} plugin's built-in
 * handles suits your design. Pass the function as the plugin's `handle` option.
 *
 * The function is called for each matrix, with its size and whether it's in
 * use. It returns an {@link OverlayPart}, which describes the element to draw.
 * The plugin makes that element draggable, so you only describe how it looks.
 * Position it with CSS, against a box that covers the matrix.
 *
 * The plugin also gives the element the class `bamboo-matrix-resize`. The
 * plugin's stylesheet uses it to hide the handle except while the pointer is
 * over the matrix, the caret is in it, or it's being dragged.
 *
 * @example
 * ```ts
 * import {
 *   defaults,
 *   matrixResizing,
 *   type MatrixResizeHandle,
 * } from "@bamboo-math/input";
 *
 * const arrow: MatrixResizeHandle = ({ dragging }) => ({
 *   // Placed at the bottom right by your own CSS.
 *   class: dragging ? "my-handle my-handle-dragging" : "my-handle",
 *   children: ["↘"],
 * });
 *
 * const plugins = [defaults(), matrixResizing({ handle: arrow })];
 * ```
 */
export type MatrixResizeHandle = (view: MatrixResizeHandleView) => OverlayPart;

/**
 * The names of the built-in handles, each drawn by a
 * class of its own in `matrix-resizing.css`, which reads its size and color
 * from `--bamboo-matrix-resize-size` and `--bamboo-matrix-resize-color`:
 *
 * - `corner`: an L-shaped corner just outside the matrix's bottom right, like
 *   a window's resize corner. Being outside the matrix, it's clipped with the
 *   math where the input scrolls.
 * - `circle`: a dot on the bottom end of the matrix's right bracket, which
 *   grows while it's pointed at or dragged.
 * - `triangle`: a solid triangle inside the matrix's bottom right corner, like
 *   a text area's resize grip.
 * - `grip`: dots arranged in a triangle inside the matrix's bottom right
 *   corner, like a window's size grip.
 */
export type MatrixResizeHandleName = "corner" | "circle" | "triangle" | "grip";

/**
 * The built-in handle with this name.
 */
export function builtInHandle(
  name: MatrixResizeHandleName,
): MatrixResizeHandle {
  return () => ({ class: `bamboo-matrix-resize-${name}` });
}
