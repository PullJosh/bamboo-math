import {
  bead,
  chars,
  integral,
  limit,
  product,
  sum,
} from "@bamboo-math/strands";
import { strand, testPiece } from "../fixtures/index.js";

const limits = (lower: string, upper: string) => ({
  lower: chars(lower),
  upper: chars(upper),
});

testPiece({
  roundTrips: [
    [
      "a sum",
      "\\sum_{i=1}^{n}i",
      strand(bead(sum, {}, limits("i=1", "n")), "i"),
    ],
    [
      "a sum with no limits, before a letter",
      "\\sum i",
      strand(bead(sum), "i"),
    ],
    [
      "a product",
      "\\prod_{i=1}^{n}i",
      strand(bead(product, {}, limits("i=1", "n")), "i"),
    ],
    [
      "an integral",
      "\\int_{0}^{1}xdx",
      strand(bead(integral, {}, limits("0", "1")), "xdx"),
    ],
    [
      "a limit",
      "\\lim_{x\\to0}x",
      strand(bead(limit, {}, { lower: chars("x→0") }), "x"),
    ],
  ],
  reads: [
    [
      "\\int_0^1x\\,\\mathrm{d}x",
      strand(bead(integral, {}, limits("0", "1")), "xdx"),
    ],
  ],
});
