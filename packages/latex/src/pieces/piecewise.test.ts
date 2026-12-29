import { bead, chars, piecewise } from "@bamboo-math/strands";
import { testPiece } from "../fixtures/index.js";

const cases = (
  separator: "," | ";" | "space" | "if",
  rows: [value: string, condition: string][],
  otherwise?: string,
) => [
  bead(
    piecewise,
    { separator },
    {
      cases: rows.map(([value, condition]) => ({
        value: chars(value),
        condition: chars(condition),
      })),
      ...(otherwise !== undefined && { otherwise: chars(otherwise) }),
    },
  ),
];

testPiece({
  roundTrips: [
    [
      "if",
      "\\begin{cases}x & \\text{if }x\\ge0\\\\-x & \\text{if }x<0\\end{cases}",
      cases("if", [
        ["x", "x≥0"],
        ["−x", "x<0"],
      ]),
    ],
    [
      "commas",
      "\\begin{cases}1, & x>0\\end{cases}",
      cases(",", [["1", "x>0"]]),
    ],
    [
      "spaces",
      "\\begin{cases}1 & x>0\\end{cases}",
      cases("space", [["1", "x>0"]]),
    ],
    [
      "if, with an otherwise",
      "\\begin{cases}x & \\text{if }x\\ge0\\\\0 & \\text{otherwise}\\end{cases}",
      cases("if", [["x", "x≥0"]], "0"),
    ],
    [
      "commas, with an otherwise",
      "\\begin{cases}x, & x\\ge0\\\\0, & \\text{otherwise}\\end{cases}",
      cases(",", [["x", "x≥0"]], "0"),
    ],
    [
      "spaces, with an otherwise",
      "\\begin{cases}1 & x>0\\\\0 & \\text{otherwise}\\end{cases}",
      cases("space", [["1", "x>0"]], "0"),
    ],
  ],
  reads: [
    [
      "\\begin{cases}x, & x>0\\\\0, & x\\le0\\end{cases}",
      cases(",", [
        ["x", "x>0"],
        ["0", "x≤0"],
      ]),
    ],
    [
      "\\begin{cases}1 & \\text{if } x>0\\\\0 & \\text{if } x\\le0\\end{cases}",
      cases("if", [
        ["1", "x>0"],
        ["0", "x≤0"],
      ]),
    ],
    [
      "\\begin{cases}1 & x>0\\\\0 & x\\le0\\end{cases}",
      cases("space", [
        ["1", "x>0"],
        ["0", "x≤0"],
      ]),
    ],
    [
      "\\begin{cases}1 & \\text{if } x>0\\\\0 & \\text{otherwise}\\end{cases}",
      cases("if", [["1", "x>0"]], "0"),
    ],
    [
      "\\begin{cases}1, & x>0\\\\0, & \\text{ otherwise}.\\end{cases}",
      cases(",", [["1", "x>0"]], "0"),
    ],
    [
      "\\begin{cases}1 & x>0\\\\0 & \\text{else}\\\\\\end{cases}",
      cases("space", [["1", "x>0"]], "0"),
    ],
    [
      "\\begin{cases}1 & x>0\\\\0 & \\text{elsewhere}\\end{cases}",
      cases("space", [["1", "x>0"]], "0"),
    ],
    [
      "\\begin{cases}1, & \\text{if } x>0\\\\0, & \\text{if } x\\le0\\end{cases}",
      cases("if", [
        ["1", "x>0"],
        ["0", "x≤0"],
      ]),
    ],
  ],
  unread: [
    [
      "\\begin{cases}0 & \\text{otherwise}\\\\1 & x>0\\end{cases}",
      "unsupported",
    ],
    ["\\begin{cases}0 & \\text{otherwise}\\end{cases}", "unsupported"],
    [
      "\\begin{cases}\\text{otherwise} & 0\\\\1 & x>0\\end{cases}",
      "unsupported",
    ],
    [
      "\\begin{cases}1 & x>0\\\\0 & x\\text{otherwise}\\end{cases}",
      "unsupported",
    ],
    ["\\begin{cases}1&2&3\\end{cases}", "unsupported"],
    ["\\begin{cases}1&2\\\\3\\end{cases}", "raggedRows"],
  ],
});
