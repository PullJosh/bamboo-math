import { frac, strand, testPiece } from "../fixtures/index.js";

const half = frac("1", "2");

testPiece({
  roundTrips: [
    ["a fraction", "\\frac{x+1}{2}x", strand(frac("x+1", "2"), "x")],
    ["an empty slot", "\\frac{x}{}", strand(frac("x", ""))],
  ],
  reads: [
    ["\\frac12", [half]],
    ["\\dfrac{x+1}{2}", [frac("x+1", "2")]],
    ["\\frac{}{2}", [frac("", "2")]],
    ["3\\frac12", strand("3", half)],
  ],
  unread: [
    ["\\frac{1}", "missingOperand"],
    ["\\frac{1}{", "unmatchedBracket"],
  ],
});
