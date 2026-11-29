import type { OverlayPart } from "../../overlay.js";

// The handles `matrixResizing` can draw in a matrix's corner. A handle is a
// function from a matrix to the overlay part the pointer drags; the plugin
// adds the drag. Each built-in one is named, and drawn by its class in
// `matrix-resizing.css`.

/**
 * AI-GENERATED DESCRIPTION: What a {@link MatrixResizeHandle} is told about
 * the matrix it's drawn for.
 */
export interface MatrixResizeHandleView {
  /** AI-GENERATED DESCRIPTION: How many rows the matrix has. */
  rows: number;
  /** AI-GENERATED DESCRIPTION: How many columns the matrix has. */
  cols: number;
  /**
   * AI-GENERATED DESCRIPTION: Whether the head of the selection is in one of
   * the matrix's cells.
   */
  active: boolean;
  /** AI-GENERATED DESCRIPTION: Whether this handle is being dragged now. */
  dragging: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: A function that draws the handle
 * {@link matrixResizing} puts on each matrix, returning the overlay part the
 * user drags.
 *
 * The part is placed by CSS against the box over the matrix. The plugin adds
 * the drag itself and the class `math-matrix-resize`, whose styles show the
 * handle only while the pointer is over the matrix, the caret is in it, or
 * it's being dragged. Pass one to the plugin's `handle` option in place of a
 * built-in handle's name.
 */
export type MatrixResizeHandle = (view: MatrixResizeHandleView) => OverlayPart;

/**
 * AI-GENERATED DESCRIPTION: The names of the built-in handles, each drawn by a
 * class of its own in `matrix-resizing.css`, which reads its size and color
 * from `--math-matrix-resize-size` and `--math-matrix-resize-color`:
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
 * AI-GENERATED DESCRIPTION: The built-in handle with this name.
 */
export function builtInHandle(
  name: MatrixResizeHandleName,
): MatrixResizeHandle {
  return () => ({ class: `math-matrix-resize-${name}` });
}
