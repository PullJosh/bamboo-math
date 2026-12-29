import { bead, chars, matrix } from "@bamboo-math/strands";
import { testPiece } from "../fixtures/index.js";

const matrixOf = (...rows: string[][]) =>
  bead(
    matrix,
    {},
    { cells: rows.map((row) => row.map((cell) => ({ entry: chars(cell) }))) },
  );

testPiece({
  roundTrips: [
    [
      "a matrix",
      "\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}",
      [matrixOf(["a", "b"], ["c", "d"])],
    ],
  ],
  reads: [
    [
      "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}",
      [matrixOf(["1", "2"], ["3", "4"])],
    ],
    ["\\begin{bmatrix} a \\\\ b \\\\ \\end{bmatrix}", [matrixOf(["a"], ["b"])]],
    ["\\begin{matrix}&\\end{matrix}", [matrixOf(["", ""])]],
  ],
  unread: [
    ["\\begin{pmatrix}1&2\\\\3\\end{pmatrix}", "raggedRows"],
    ["\\begin{pmatrix}1\\end{bmatrix}", "unmatchedBracket"],
    ["\\begin{pmatrix}1", "unmatchedBracket"],
    ["\\begin{pmatrix}\\text{otherwise}\\end{pmatrix}", "unsupported"],
  ],
});
