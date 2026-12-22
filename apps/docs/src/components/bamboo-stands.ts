// The stands of bamboo the docs draw (see Bamboo.tsx): the one in the
// bottom-right corner of every page, and the grove around the editor.

import { DARK, type Leaf, LIGHT, type Stalk, type Stand } from "./Bamboo.tsx";

// The corner's, laid out in its own SVG units. CornerBamboo.tsx places it.
//
// Most stalks rise from below the bottom edge, and a couple lean in from
// just past the corner, crossing them. Two run much taller than the rest, up
// toward the top of the screen, so the stand reads as the edge of a grove
// rather than a picture set in the corner.
export const cornerStand: Stand = {
  width: 400,
  height: 720,
  stalks: [
    {
      x: 372,
      y: 730,
      lean: -4,
      segments: 15,
      segmentLength: 42,
      width: 15,
      color: DARK,
      leaves: [
        { node: 6, side: -1, length: 40, droop: 26 },
        { node: 8, side: 1, length: 34, droop: 34 },
        { node: 12, side: -1, length: 36, droop: 30 },
      ],
    },
    {
      x: 262,
      y: 735,
      lean: -6,
      segments: 8,
      segmentLength: 40,
      width: 13,
      color: DARK,
      leaves: [{ node: 5, side: -1, length: 38, droop: 28 }],
    },
    {
      x: 416,
      y: 742,
      lean: -27,
      segments: 8,
      segmentLength: 41,
      width: 15,
      color: LIGHT,
      leaves: [{ node: 5, side: -1, length: 40, droop: 30 }],
    },
    {
      x: 338,
      y: 740,
      lean: -16,
      segments: 13,
      segmentLength: 41,
      width: 16,
      color: LIGHT,
      leaves: [
        { node: 5, side: 1, length: 42, droop: 22 },
        { node: 8, side: -1, length: 40, droop: 28 },
      ],
    },
    {
      x: 196,
      y: 730,
      lean: 5,
      segments: 5,
      segmentLength: 36,
      width: 12,
      color: LIGHT,
      leaves: [{ node: 3, side: -1, length: 32, droop: 32 }],
    },
    {
      x: 446,
      y: 716,
      lean: -42,
      segments: 6,
      segmentLength: 38,
      width: 13,
      color: LIGHT,
      leaves: [],
    },
  ],
};

// A stable random number in [0, 1) for a stalk, from which side of the
// grove it grows on, its place counting in from that side, and which of its
// traits it's for: the same stalk keeps its look as the screen resizes,
// which only adds or takes away stalks farthest from the edge.
function chance(side: number, place: number, trait: number): number {
  let h = Math.imul(
    side * 7919 + place * 104_729 + trait * 1_299_709,
    2_654_435_761,
  );
  h ^= h >>> 15;
  h = Math.imul(h, 2_246_822_519);
  h ^= h >>> 13;
  return (h >>> 0) / 4_294_967_296;
}

function between(low: number, high: number, at: number): number {
  return low + (high - low) * at;
}

/** How far in from each side the grove reaches, as a share of its width. */
export const GROVE_REACH = 0.16;

// The grove in the bottom corners of the editor (../editor/EditorGrove.tsx),
// laid out in CSS pixels for a screen `width` wide, with `height` for the
// tallest stalks to grow into and `margin` of room beside the editor's
// column on each side. Tall stalks fill the margins and lean in toward the
// work, and any reach left past them has low shoots. On a narrow screen,
// with no margin, the tall stalks keep to a strip at each edge.
export function groveStand(
  width: number,
  height: number,
  margin: number,
): Stand {
  // How far in from each edge the stalks stay tall, and grow at all.
  const tall = Math.max(120, Math.min(margin + 40, 440));
  const reach = width * GROVE_REACH;
  const back: Stalk[] = [];
  const front: Stalk[] = [];

  ([-1, 1] as const).forEach((side, sideIndex) => {
    // Counting in from this side's edge: `from` is the distance from it.
    const at = (from: number) => (side < 0 ? from : width - from);
    let from = -18;
    for (let place = 0; from < reach; place++) {
      const r = (trait: number) => chance(sideIndex, place, trait);
      // 0 at the edge, 1 where the tall stalks end, and past 1 beyond.
      const inward = from / tall;
      const inTall = inward < 1;
      const next =
        from + (inTall ? between(30, 52, r(0)) : between(55, 120, r(0)));
      // Out among the shoots, some places stay bare.
      if (!inTall && r(1) < 0.25) {
        from = next;
        continue;
      }
      // How high it grows: tallest at the edge, falling away inward.
      const rise = inTall
        ? height * between(0.55, 0.92, r(2)) * (1 - 0.45 * inward)
        : height * between(0.1, 0.24, r(2));
      const segmentLength = between(34, 44, r(3));
      const segments = Math.max(3, Math.round(rise / segmentLength));
      // Toward the middle: a positive lean is to the right.
      const lean =
        -side * (inTall ? between(1, 9, r(4)) : between(-4, 6, r(4)));
      const leaves: Leaf[] = [];
      const leafCount = Math.max(
        segments > 5 ? 1 : 0,
        Math.round(segments / 4 + r(5) - 0.4),
      );
      for (let l = 0; l < leafCount; l++) {
        const lr = (trait: number) =>
          chance(sideIndex, place, 10 + l * 4 + trait);
        leaves.push({
          node: Math.min(
            segments - 2,
            Math.round(between(0.35, 0.85, lr(0)) * (segments - 1)),
          ),
          side: (l + Math.round(r(6))) % 2 === 0 ? 1 : -1,
          length: between(30, 42, lr(1)),
          droop: between(20, 34, lr(2)),
        });
      }
      const stalk: Stalk = {
        x: at(from),
        y: height + between(4, 20, r(7)),
        lean,
        segments,
        segmentLength,
        width: Math.min(16, 10 + segments * 0.45) - r(8) * 2,
        color: r(9) < 0.45 ? DARK : LIGHT,
        leaves,
      };
      (stalk.color === DARK ? back : front).push(stalk);
      from = next;
    }
    // A couple lean in steeply from past each bottom corner, crossing the
    // rest, as in the corner stand.
    [0, 1].forEach((k) => {
      const r = (trait: number) => chance(sideIndex, 1000 + k, trait);
      front.push({
        x: at(-30 - k * 28),
        y: height - 10 - k * 30,
        lean: -side * between(26, 42, r(0)) - side * k * 8,
        segments: Math.round(between(5, 8, r(1))) - k,
        segmentLength: between(36, 42, r(2)),
        width: 14 - k,
        color: LIGHT,
        leaves:
          k === 0
            ? [{ node: 3, side: side < 0 ? 1 : -1, length: 38, droop: 30 }]
            : [],
      });
    });
  });

  return { width, height, stalks: [...back, ...front] };
}
