import type { OverlayPart } from "../../overlay.js";

// The handles `matrixResizing` can draw in a matrix's corner. A handle is a
// function from a matrix to the overlay part the pointer drags; the plugin
// adds the drag. Each built-in one is made by a function taking its looks,
// which it passes to `matrix-resizing.css` as custom properties.

/** What a matrix's resize handle is drawn for. */
export interface MatrixResizeHandleView {
  rows: number;
  cols: number;
  /** Whether the caret is in one of the matrix's cells. */
  active: boolean;
  /** Whether this handle is being dragged. */
  dragging: boolean;
}

/**
 * Draws a matrix's resize handle: the overlay part the pointer drags, placed
 * by its CSS against the box over the matrix. `matrixResizing` gives it the
 * class `math-matrix-resize`, which shows it only while the pointer is over
 * the matrix, the caret is in it, or it's being dragged, and gives it its
 * drag.
 */
export type MatrixResizeHandle = (view: MatrixResizeHandleView) => OverlayPart;

/** How a built-in handle looks. */
export interface MatrixResizeHandleStyle {
  /** How big the handle is, as a CSS length. Each handle has its own default. */
  size?: string;
  /** Its color, as a CSS color. By default, the text's. */
  color?: string;
}

/**
 * An L-shaped corner just outside the matrix's bottom right, as a window's
 * resize corner. Like the math, it's clipped where the input scrolls.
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
 * A dot centered on the corner of the matrix's right bracket, where its line
 * ends, which grows while it's pointed at or dragged.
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
 * A solid right triangle in the matrix's bottom right corner, inside it, as
 * a text area's resize grip.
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
 * Dots in a triangle in the matrix's bottom right corner, inside it, as a
 * window's size grip.
 */
export function matrixResizeGrip(
  style: MatrixResizeHandleStyle = {},
): MatrixResizeHandle {
  return () => ({
    class: "math-matrix-resize-grip",
    attributes: { style: styleOf(style) },
  });
}

/** The handle `matrixResizing` draws unless given another. */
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
