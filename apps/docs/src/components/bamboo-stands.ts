// The bamboo stand in the bottom-right corner of every page (see
// Bamboo.tsx), laid out in its own SVG units. CornerBamboo.tsx places it.

import { DARK, LIGHT, type Stand } from "./Bamboo.tsx";

// Most stalks rise from below the bottom edge, and a couple lean in from
// just past the corner, crossing them. Two run much taller than the rest, up
// toward the top of the screen, and fade out on the way (bamboo.css), so the
// stand reads as the edge of a grove that carries on past the screen rather
// than a picture set in the corner.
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
