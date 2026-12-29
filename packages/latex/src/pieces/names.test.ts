import { expect, test } from "vitest";
import { latex } from "../index.js";
import { strand, testPiece } from "../fixtures/index.js";

testPiece({
  names: {
    functions: ["sin", "sinh", "cos", "lcm", "cost", "f"],
    symbols: ["cost"],
  },
  roundTrips: [
    ["a function LaTeX has a command for", "\\sin x", strand("sinx")],
    ["a function in a run of letters", "2x\\sin y", strand("2xsiny")],
    ["the longest name", "\\sinh x", strand("sinhx")],
    [
      "functions LaTeX has and hasn't a command for",
      "\\sin x+\\operatorname{lcm}(a,b)",
      strand("sinx+lcm(a,b)"),
    ],
    [
      "a declared symbol, over a function of the same name",
      "2\\mathrm{cost}",
      strand("2cost"),
    ],
    ["a one-letter function as a letter", "f(x)", strand("f(x)")],
  ],
  reads: [
    ["\\operatorname{sin}x", strand("sinx")],
    ["\\mathrm{d}x", strand("dx")],
  ],
  unread: [["\\mathrm x", "missingOperand"]],
});

test("without names, letters are written on their own", () => {
  expect(latex().write(strand("sinx")).result).toBe("sinx");
});
