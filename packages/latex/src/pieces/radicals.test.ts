import { bead, chars, radical } from "@bamboo-math/strands";
import { strand, testPiece } from "../fixtures/index.js";

const cubeRoot = bead(radical, {}, { index: chars("3"), radicand: chars("x") });

testPiece({
  roundTrips: [
    [
      "a square root",
      "\\sqrt{x+1}",
      [bead(radical, {}, { radicand: chars("x+1") })],
    ],
    ["a root with an index", "\\sqrt[3]{x}", [cubeRoot]],
    [
      "a root in an index",
      "\\sqrt[\\sqrt[3]{x}]{y}",
      [bead(radical, {}, { index: [cubeRoot], radicand: chars("y") })],
    ],
  ],
  reads: [
    ["\\sqrt2", [bead(radical, {}, { radicand: chars("2") })]],
    [
      "\\sqrt[{]}]{x}]",
      strand(
        bead(radical, {}, { index: chars("]"), radicand: chars("x") }),
        "]",
      ),
    ],
  ],
  unread: [["\\sqrt[3{x}", "unmatchedBracket"]],
});
