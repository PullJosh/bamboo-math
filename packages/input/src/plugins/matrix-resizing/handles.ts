import type { OverlayPart } from "../../overlay.js";

// The handles `matrixResizing` can draw in a matrix's corner. A handle is a
// function from a matrix to the overlay part the pointer drags; the plugin
// adds the drag. Each built-in one is made by a function taking its looks,
// which it passes to `matrix-resizing.css` as custom properties.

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
 * it's being dragged. The built-in handles are made by
 * {@link matrixResizeCorner}, {@link matrixResizeCircle},
 * {@link matrixResizeTriangle} and {@link matrixResizeGrip}.
 */
export type MatrixResizeHandle = (view: MatrixResizeHandleView) => OverlayPart;

/**
 * AI-GENERATED DESCRIPTION: The size and color of a built-in matrix resize
 * handle. Each is set as a custom property on the handle, so CSS can set them
 * instead.
 */
export interface MatrixResizeHandleStyle {
  /**
   * AI-GENERATED DESCRIPTION: How big the handle is, as a CSS length. Each
   * handle has its own default.
   */
  size?: string;
  /**
   * AI-GENERATED DESCRIPTION: The handle's color, as a CSS color.
   *
   * @defaultValue the color of the text around the matrix
   */
  color?: string;
}

/**
 * AI-GENERATED DESCRIPTION: Makes a resize handle drawn as an L-shaped corner
 * just outside the matrix's bottom right, like a window's resize corner.
 *
 * Because it's outside the matrix, it's clipped with the math where the input
 * scrolls. This is the handle {@link matrixResizing} draws by default.
 *
 * @example
 * ```ts
 * import { matrixResizeCorner, matrixResizing } from "@math-libraries/input";
 *
 * const plugin = matrixResizing({
 *   handle: matrixResizeCorner({ size: "8px", color: "steelblue" }),
 * });
 * ```
 */
export function matrixResizeCorner(
  style: MatrixResizeHandleStyle = {},
): MatrixResizeHandle {
  return () => ({
    class: "math-matrix-resize-corner",
    attributes: { style: styleOf(style) },
  });
}

/**
 * AI-GENERATED DESCRIPTION: Makes a resize handle drawn as a dot on the
 * bottom end of the matrix's right bracket, which grows while it's pointed at
 * or dragged.
 */
export function matrixResizeCircle(
  style: MatrixResizeHandleStyle = {},
): MatrixResizeHandle {
  return () => ({
    class: "math-matrix-resize-circle",
    attributes: { style: styleOf(style) },
  });
}

/**
 * AI-GENERATED DESCRIPTION: Makes a resize handle drawn as a solid triangle
 * inside the matrix's bottom right corner, like a text area's resize grip.
 */
export function matrixResizeTriangle(
  style: MatrixResizeHandleStyle = {},
): MatrixResizeHandle {
  return () => ({
    class: "math-matrix-resize-triangle",
    attributes: { style: styleOf(style) },
  });
}

/**
 * AI-GENERATED DESCRIPTION: Makes a resize handle drawn as dots arranged in a
 * triangle inside the matrix's bottom right corner, like a window's size grip.
 */
export function matrixResizeGrip(
  style: MatrixResizeHandleStyle = {},
): MatrixResizeHandle {
  return () => ({
    class: "math-matrix-resize-grip",
    attributes: { style: styleOf(style) },
  });
}

/**
 * AI-GENERATED DESCRIPTION: The handle {@link matrixResizing} draws when it's
 * given none: {@link matrixResizeCorner} with its default size and color.
 */
export const defaultMatrixResizeHandle: MatrixResizeHandle =
  matrixResizeCorner();

/** A handle's looks as custom properties, or nothing for the defaults. */
function styleOf({ size, color }: MatrixResizeHandleStyle): string | undefined {
  const properties = [
    size !== undefined && `--math-matrix-resize-size: ${size}`,
    color !== undefined && `--math-matrix-resize-color: ${color}`,
  ].filter(Boolean);
  return properties.length ? properties.join("; ") : undefined;
}
