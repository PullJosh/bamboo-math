import { bead, chars, matrix, system } from "@bamboo-math/strands";
import { testPiece } from "../fixtures/index.js";

const systemOf = (...equations: string[]) =>
  bead(
    system,
    {},
    { equations: equations.map((text) => ({ equation: chars(text) })) },
  );

testPiece({
  roundTrips: [
    [
      "a system",
      "\\begin{cases}x+y=2\\\\x-y=0\\end{cases}",
      [systemOf("x+y=2", "x−y=0")],
    ],
    [
      "a matrix in a system, whose columns are its own",
      "\\begin{cases}\\begin{bmatrix}1&2\\end{bmatrix}\\end{cases}",
      [
        bead(
          system,
          {},
          {
            equations: [
              {
                equation: [
                  bead(
                    matrix,
                    {},
                    { cells: [[{ entry: chars("1") }, { entry: chars("2") }]] },
                  ),
                ],
              },
            ],
          },
        ),
      ],
    ],
  ],
  unread: [
    ["\\begin{cases}x\\\\y&1\\end{cases}", "raggedRows"],
    ["\\begin{cases}\\text{if}x\\end{cases}", "unsupported"],
  ],
});
