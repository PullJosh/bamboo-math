import type { Box } from "../overlay.js";
import type { Range } from "../range.js";
import { addressKey, drawnStrandAt, type DrawnStrand } from "./draw.js";

// Measures the highlight: the rectangles drawn behind what a range covers,
// as few as its shape allows (ADR 0026).

export type { Box };

/**
 * The rectangles that highlight a range. A strand range is one rectangle,
 * across from where the caret would be drawn at its first gap to where it
 * would be at its last, and up and down over its beads' border boxes and at
 * least the caret's own box there. A slot range is a rectangle for each of
 * its slots, or one around them all when they're cells of one slot array. A
 * collapsed range has none.
 */
export function highlightBoxes(root: DrawnStrand, range: Range): Box[] {
  const drawn = drawnStrandAt(root, range.path);
  if (range.kind === "strand") {
    if (range.start === range.end) return [];
    return [strandRangeBox(drawn, range.start, range.end)];
  }
  const { slots } = drawn.beads[range.bead]!;
  const boxes = range.slots.map((address) =>
    slots.get(addressKey(address))!.element.getBoundingClientRect(),
  );
  const [first] = range.slots;
  const oneArray =
    first &&
    "array" in first &&
    range.slots.every((a) => "array" in a && a.array === first.array);
  return oneArray ? [bounding(boxes)] : boxes.map(plain);
}

/**
 * The box of the run of a drawn strand from gap `start` to gap `end`, as a
 * strand range's highlight covers it: across from where the caret would be
 * drawn at `start` to where it would be at `end`, and up and down over the
 * beads' border boxes and at least the caret's own box there. An empty run
 * is as wide as the caret.
 */
export function strandRangeBox(
  drawn: DrawnStrand,
  start: number,
  end: number,
): Box {
  const first = caretBox(drawn, start);
  const last = caretBox(drawn, end);
  const beads = drawn.beads.slice(start, end);
  const { top, bottom } = bounding([
    first,
    last,
    ...beads.map((bead) => bead.element.getBoundingClientRect()),
  ]);
  return {
    left: first.left,
    top,
    right: Math.max(last.left, first.right),
    bottom,
  };
}

/**
 * The caret's box at a gap of a drawn strand, measured with a stand-in for
 * the caret, which takes no room, so measuring moves nothing.
 */
function caretBox(drawn: DrawnStrand, gap: number): Box {
  const probe = document.createElement("span");
  probe.setAttribute("data-caret", "");
  drawn.element.insertBefore(probe, drawn.beads[gap]?.element ?? null);
  const box = plain(probe.getBoundingClientRect());
  probe.remove();
  return box;
}

function bounding(boxes: Box[]): Box {
  return {
    left: Math.min(...boxes.map((b) => b.left)),
    top: Math.min(...boxes.map((b) => b.top)),
    right: Math.max(...boxes.map((b) => b.right)),
    bottom: Math.max(...boxes.map((b) => b.bottom)),
  };
}

function plain({ left, top, right, bottom }: Box): Box {
  return { left, top, right, bottom };
}
