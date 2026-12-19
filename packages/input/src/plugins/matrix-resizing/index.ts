import {
  matrix,
  samePath,
  strandAt,
  type Bead,
  type PathStep,
  type SlotArrayItem,
  type Strand,
} from "@bamboo-math/strands";
import type { NavigationConfig } from "../../config.js";
import type { Overlay } from "../../overlay.js";
import { definePlugin } from "../../plugin.js";
import type { Selection } from "../../selection.js";
import { presentSlots } from "../../structure-edits.js";
import {
  builtInHandle,
  type MatrixResizeHandle,
  type MatrixResizeHandleName,
} from "./handles.js";

// The `matrixResizing` plugin (ADR 0032): a handle in each matrix's bottom
// right corner that drags the matrix to more or fewer rows and columns. It's
// not in `defaults()`. Its handle is drawn by a `MatrixResizeHandle`, from
// `handles.ts`, and styled by `matrix-resizing.css`, beside it. From the keyboard, Enter and `,` add a row or column and Backspace in an
// empty one takes it away.

/** Options for the {@link matrixResizing} plugin. */
export interface MatrixResizingOptions {
  /**
   * The handle drawn on each matrix: a built-in
   * one by name, or your own {@link MatrixResizeHandle}.
   *
   * The built-in handles are `"corner"`, an L just outside the matrix's
   * bottom right corner; `"circle"`, a dot on the bottom end of its right
   * bracket; `"triangle"`, a solid triangle inside its bottom right corner;
   * and `"grip"`, dots in a triangle there. Their size and color are set in
   * CSS, with `--bamboo-matrix-resize-size` and `--bamboo-matrix-resize-color`.
   *
   * @defaultValue `"corner"`
   */
  handle?: MatrixResizeHandleName | MatrixResizeHandle;
  /**
   * Where the matrix's new size, such as "3×2", is
   * shown beside the handle while it's dragged, or `false` to not show it.
   *
   * @defaultValue `"below"`
   */
  sizeLabel?: MatrixResizeSizeLabel;
}

/**
 * Which side of the handle {@link matrixResizing}
 * shows a matrix's size on while it's dragged, or `false` for nowhere.
 */
export type MatrixResizeSizeLabel =
  "below" | "above" | "left" | "right" | false;

/** A matrix in the contents: the strand holding it and its index there. */
interface FoundMatrix {
  path: PathStep[];
  index: number;
  rows: number;
  cols: number;
}

/**
 * The plugin that puts a handle on each matrix's
 * bottom right corner, which the user drags to add or remove rows and
 * columns.
 *
 * Moving the handle by one row's height or one column's width changes the
 * size by one, and the screen reader announces the new size. The whole drag
 * is one undo step, and Escape cancels it. Dragging back within the same drag
 * restores what the removed rows and columns held. From the keyboard, the
 * same edits are made by the `matrices` plugin's keys, and Backspace in an
 * empty row or column removes it.
 *
 * It isn't in {@link defaults}, and it needs the `matrices` plugin. Its styles
 * are in `@bamboo-math/input/dom/matrix-resizing.css`, which
 * `defaults.css` doesn't include.
 *
 * @example
 * ```ts
 * import { defaults, matrixResizing } from "@bamboo-math/input";
 *
 * const plugins = [
 *   defaults(),
 *   matrixResizing({ handle: "grip", sizeLabel: "right" }),
 * ];
 * ```
 */
export const matrixResizing = definePlugin(
  "matrixResizing",
  (options: MatrixResizingOptions = {}) => ({
    requires: ["matrices"],
    // A read-only input can't be resized, so it shows no handles.
    overlays: ({ state, config, drag, readOnly }) =>
      (readOnly ? [] : matricesIn(state.root, config)).map((found): Overlay => {
        const { handle: given = "corner" } = options;
        const draw = typeof given === "string" ? builtInHandle(given) : given;
        const key = keyOf(found);
        const sizeLabel = options.sizeLabel ?? "below";
        const dragging = drag?.plugin === "matrixResizing" && drag.key === key;
        const active = inside(state.selection, found);
        const handle = draw({
          rows: found.rows,
          cols: found.cols,
          active,
          dragging,
        });
        const grid = {
          path: found.path,
          bead: found.index,
          array: "cells",
        };
        return {
          at: { path: found.path, index: found.index },
          key,
          class: "bamboo-matrix-resize-zone",
          attributes: {
            "data-active": active || undefined,
          },
          children: [
            {
              ...handle,
              class: ["bamboo-matrix-resize", handle.class]
                .filter(Boolean)
                .join(" "),
              attributes: { title: "Drag to resize", ...handle.attributes },
              drag: {
                threshold: 0,
                move(tx, { dx, dy, box }) {
                  // Moving the handle by a row's or column's size, as it was
                  // when the drag began, adds or takes away one.
                  const rowStep = (box.bottom - box.top) / found.rows;
                  const colStep = (box.right - box.left) / found.cols;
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
            ...(dragging && sizeLabel
              ? [
                  {
                    class: "bamboo-matrix-resize-size",
                    float: true,
                    attributes: { "data-placement": sizeLabel },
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
