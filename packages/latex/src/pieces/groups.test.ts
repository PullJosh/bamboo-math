import { strand, testPiece } from "../fixtures/index.js";

testPiece({
  roundTrips: [["things side by side", "x+1", strand("x+1")]],
  reads: [
    ["{x+1}", strand("x+1")],
    ["2{}x", strand("2x")],
  ],
  unread: [
    ["", "empty"],
    ["{x", "unmatchedBracket"],
    ["x}", "unmatchedBracket"],
    ["\\text{hi}", "unsupported"],
    ["\\mathbb{R}", "unsupported"],
    ["\\begin{align}x\\end{align}", "unsupported"],
    ["\\begin", "unexpected"],
    ["x&y", "unexpected"],
  ],
});
