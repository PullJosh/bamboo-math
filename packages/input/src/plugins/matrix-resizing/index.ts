import {
  matrix,
  samePath,
  strandAt,
  type Bead,
  type PathStep,
  type SlotArrayItem,
  type Strand,
} from "@math-libraries/strands";
import type { NavigationConfig } from "../../config.js";
import type { Overlay } from "../../overlay.js";
import { definePlugin } from "../../plugin.js";
import type { Selection } from "../../selection.js";
import { presentSlots } from "../../structure-edits.js";

// The `matrixResizing` plugin (ADR 0032): a handle in each matrix's bottom
// right corner that drags the matrix to more or fewer rows and columns. It's
// not in `defaults()`. Its handle is styled by `matrix-resizing.css`, beside
// it. From the keyboard, Enter and `,` add a row or column and Backspace in an
// empty one takes it away.

/** Options for `matrixResizing`. */
export interface MatrixResizingOptions {
  /**
   * How far, in CSS pixels, the handle moves to add or take away one row or
   * column. By default, the size of a row or column where the drag began.
   */
  step?: number;
}

/** A matrix in the contents: the strand holding it and its index there. */
interface FoundMatrix {
  path: PathStep[];
  index: number;
  rows: number;
  cols: number;
}

/**
 * Matrices: a handle in each matrix's bottom right corner that drags it to
 * more or fewer rows and columns. Dragging back brings back what the rows and
 * columns it took away held, and Escape cancels the drag. Requires
 * `matrices`.
 */
export const matrixResizing = definePlugin(
  "matrixResizing",
  (options: MatrixResizingOptions = {}) => ({
    requires: ["matrices"],
    overlays: ({ state, config, drag }) =>
      matricesIn(state.root, config).map((found): Overlay => {
        const key = keyOf(found);
        const dragging = drag?.plugin === "matrixResizing" && drag.key === key;
        const grid = {
          path: found.path,
          bead: found.index,
          array: "cells",
        };
        return {
          at: { path: found.path, index: found.index },
          key,
          class: "math-matrix-resize-zone",
          attributes: {
            "data-active": inside(state.selection, found) || undefined,
          },
          children: [
            {
              class: "math-matrix-resize",
              attributes: { title: "Drag to resize" },
              drag: {
                threshold: 0,
                move(tx, { dx, dy, box }) {
                  const rowStep =
                    options.step ?? (box.bottom - box.top) / found.rows;
                  const colStep =
                    options.step ?? (box.right - box.left) / found.cols;
                  const size = {
                    rows: found.rows + Math.round(dy / rowStep),
                    cols: found.cols + Math.round(dx / colStep),
                  };
                  if (tx.resizeGrid(grid, size)) {
                    const resized = sizeOf(tx.state.root, found);
                    tx.announce(`${resized.rows} By ${resized.cols} Matrix`);
                  }
                },
              },
            },
            ...(dragging
              ? [
                  {
                    class: "math-matrix-resize-size",
                    children: [`${found.rows}×${found.cols}`],
                  },
                ]
              : []),
          ],
        };
      }),
  }),
);

/** Every matrix in a root strand, outermost first. */
function matricesIn(root: Strand, config: NavigationConfig): FoundMatrix[] {
  const found: FoundMatrix[] = [];
  const visit = (strand: Strand, path: PathStep[]) => {
    strand.forEach((bead, index) => {
      if (bead.type === matrix.name) {
        found.push({ path, index, ...gridSize(bead) });
      }
      for (const slot of presentSlots(bead, config)) {
        visit(slot.strand, [...path, { bead: index, ...slot.address }]);
      }
    });
  };
  visit(root, []);
  return found;
}

function gridSize(bead: Bead): { rows: number; cols: number } {
  const cells = bead.slots.cells as SlotArrayItem[][];
  return { rows: cells.length, cols: cells[0]?.length ?? 0 };
}

/** The size of the matrix where `found` was, in other contents. */
function sizeOf(root: Strand, { path, index }: FoundMatrix) {
  return gridSize(strandAt(root, path)[index]!);
}

/** A key for a matrix's overlay: where the matrix is. */
function keyOf({ path, index }: FoundMatrix): string {
  return JSON.stringify([path, index]);
}

/** Whether the selection's head is in one of a matrix's cells. */
function inside({ head }: Selection, { path, index }: FoundMatrix): boolean {
  const step = head.path[path.length];
  return (
    step !== undefined &&
    step.bead === index &&
    samePath(head.path.slice(0, path.length), path)
  );
}
