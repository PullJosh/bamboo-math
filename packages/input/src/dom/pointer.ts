import type { PathStep, Position } from "@math-libraries/strands";
import { sharedDepth } from "../strand-helpers.js";
import type { DrawnStrand } from "./draw.js";

// Finds where on the drawn contents a pointer is (ADR 0024). This is the one
// place the input measures the page: keyboard navigation never does.

/** A point on the page, in client coordinates, as mouse events give it. */
export interface Point {
  x: number;
  y: number;
}

/** Where a point is: its nearest gap, and whether it's right of that gap. */
export interface Hit {
  position: Position;
  after: boolean;
}

/** A bead found on the page: the strand holding it, and its index there. */
export interface BeadLocation {
  path: PathStep[];
  index: number;
}

/**
 * A gap as drawn: the line where the caret would be, its position, and its
 * strand's drawn element and the left and right of its box.
 */
interface GapSegment {
  position: Position;
  x: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  element: Element;
}

/**
 * AI-GENERATED DESCRIPTION: Where a point is on the drawn contents: the gap
 * whose drawn segment is nearest it, anywhere in the input, and whether the
 * point is right of that gap. A gap's segment is the vertical line where the
 * caret would be drawn there, as tall as its strand's drawn box.
 *
 * Ties go to the more nested strand when the point is in or beside that
 * strand's drawn box, within half its em to either side: where a slot's edge
 * meets its bead's, as at the end of an exponent, a point just beside both
 * is by the slot, and the outer line's box only happens to reach that high.
 * A point farther out, as one in the empty space right of a piecewise bead
 * at the end of the input, goes to the outer strand, as a click right of a
 * line in a textarea goes to the end of that line. A drag passes the
 * path of the strand its selection is anchored in as `from`, and ties go
 * first to the gap that goes into the fewest beads off that path, so a drag
 * from before x² can stop after the x, where the gap before the power bead
 * meets the exponent's first gap.
 */
export function hitTest(
  root: DrawnStrand,
  { x, y }: Point,
  from?: readonly PathStep[],
): Hit {
  const measured = gapSegments(root).map((gap) => ({
    gap,
    distance: Math.hypot(x - gap.x, Math.max(gap.top - y, 0, y - gap.bottom)),
  }));
  const nearest = Math.min(...measured.map((m) => m.distance));
  // Within half a pixel of the nearest is a tie: edges that meet can measure
  // a hair apart.
  /** How many steps a gap's path goes into beads off the `from` path. */
  const off = ({ position: { path } }: GapSegment) =>
    from ? path.length - sharedDepth(from, path) : 0;
  /**
   * Whether the point is in a gap's strand's drawn box, or beside it within
   * half the strand's em, and to a hair above or below it.
   */
  const inBox = (gap: GapSegment) => {
    const side = parseFloat(getComputedStyle(gap.element).fontSize) / 2;
    return (
      x > gap.left - side &&
      x < gap.right + side &&
      y > gap.top - 0.5 &&
      y < gap.bottom + 0.5
    );
  };
  /**
   * Whether `a` wins a tie with `b`: fewer steps off the `from` path, then a
   * strand the point is by, then the more nested one if it's by both, or the
   * less nested one if it's by neither.
   */
  const beats = (a: GapSegment, b: GapSegment) => {
    if (off(a) !== off(b)) return off(a) < off(b);
    if (inBox(a) !== inBox(b)) return inBox(a);
    const deeper = a.position.path.length - b.position.path.length;
    return inBox(a) ? deeper > 0 : deeper < 0;
  };
  let best: GapSegment | undefined;
  for (const { gap, distance } of measured) {
    if (distance - nearest >= 0.5) continue;
    if (!best || beats(gap, best)) best = gap;
  }
  return { position: best!.position, after: x >= best!.x };
}

/** Every gap of every strand in the drawn contents. */
function gapSegments(root: DrawnStrand): GapSegment[] {
  const segments: GapSegment[] = [];
  const visit = (drawn: DrawnStrand, path: PathStep[]) => {
    const box = drawn.element.getBoundingClientRect();
    const rects = drawn.beads.map((bead) =>
      bead.element.getBoundingClientRect(),
    );
    for (let gap = 0; gap <= rects.length; gap++) {
      const before = rects[gap - 1];
      const after = rects[gap];
      const x =
        before && after
          ? (before.right + after.left) / 2
          : (before?.right ?? after?.left ?? (box.left + box.right) / 2);
      segments.push({
        position: { path, gap },
        x,
        top: box.top,
        bottom: box.bottom,
        left: box.left,
        right: box.right,
        element: drawn.element,
      });
    }
    drawn.beads.forEach((bead, index) => {
      for (const slot of bead.slots.values()) {
        visit(slot, [...path, { bead: index, ...slot.address! }]);
      }
    });
  };
  visit(root, []);
  return segments;
}

/**
 * The bead whose own drawing `point` on `target` is part of,
 * such as a character's glyph or a fraction's bar, as the strand holding it
 * and its index there. A slot's border, like the bar under a numerator, is
 * the bead's drawing too. `undefined` if the point is in a slot or a strand
 * but on no bead of its own.
 */
export function beadUnder(
  root: DrawnStrand,
  target: Element,
  point: Point,
): BeadLocation | undefined {
  let found = target.closest("[data-bead], [data-slot], [data-root]");
  if (found?.hasAttribute("data-slot") && onBorder(found, point)) {
    found = found.parentElement?.closest("[data-bead]") ?? null;
  }
  if (!found?.hasAttribute("data-bead")) return undefined;
  const search = (
    drawn: DrawnStrand,
    path: PathStep[],
  ): BeadLocation | undefined => {
    for (const [index, bead] of drawn.beads.entries()) {
      if (bead.element === found) return { path, index };
      if (!bead.element.contains(found)) continue;
      for (const slot of bead.slots.values()) {
        const inner = search(slot, [
          ...path,
          { bead: index, ...slot.address! },
        ]);
        if (inner) return inner;
      }
    }
    return undefined;
  };
  return search(root, []);
}

/** Whether a point is on an element's border, outside its padding box. */
function onBorder(element: Element, { x, y }: Point): boolean {
  const box = element.getBoundingClientRect();
  const left = box.left + element.clientLeft;
  const top = box.top + element.clientTop;
  return (
    x < left ||
    x > left + element.clientWidth ||
    y < top ||
    y > top + element.clientHeight
  );
}
