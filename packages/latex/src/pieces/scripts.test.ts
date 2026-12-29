import { bead, chars, subsup } from "@bamboo-math/strands";
import { frac, strand, testPiece } from "../fixtures/index.js";

const sup = (text: string) => bead(subsup, {}, { sup: chars(text) });
const both = bead(subsup, {}, { sub: chars("1"), sup: chars("2") });

testPiece({
  roundTrips: [
    ["scripts", "x_{1}^{2}", strand("x", both)],
    ["a superscript", "e^{-x}", strand("e", sup("−x"))],
    [
      "a fraction in a superscript",
      "e^{\\frac{1}{2}}",
      strand("e", bead(subsup, {}, { sup: [frac("1", "2")] })),
    ],
  ],
  reads: [
    ["x^2", strand("x", sup("2"))],
    ["x^23", strand("x", sup("2"), "3")],
    ["x^{23}", strand("x", sup("23"))],
    ["x^\\pi", strand("x", sup("π"))],
    ["x_1^2", strand("x", both)],
    ["x^2_1", strand("x", both)],
    ["x^{}", strand("x", sup(""))],
    ["\\sin^2x", strand("sin", sup("2"), "x")],
  ],
  unread: [
    ["x^", "missingOperand"],
    ["x^2^3", "doubleScript"],
    ["x_1_2", "doubleScript"],
  ],
});
