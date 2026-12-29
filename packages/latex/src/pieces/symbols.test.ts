import { chars } from "@bamboo-math/strands";
import { expect, test } from "vitest";
import { defaultLatex, latex } from "../index.js";
import { strand, testPiece } from "../fixtures/index.js";

testPiece({
  roundTrips: [
    ["chars", "x+1=y", strand("x+1=y")],
    [
      "the input's operators",
      "2\\times3-4\\cdot5\\div6\\pm7",
      strand("2×3−4⋅5÷6±7"),
    ],
    ["relations", "a\\le b\\ge c\\ne d\\approx e", strand("a≤b≥c≠d≈e")],
    ["Greek letters", "\\alpha\\theta\\pi\\Sigma\\Omega", strand("αθπΣΩ")],
    ["a command before a letter", "\\pi r", strand("πr")],
    ["LaTeX syntax", "\\{50\\%\\}", strand("{50%}")],
    ["an arrow and infinity", "x\\to\\infty", strand("x→∞")],
    ["set operators", "k\\in A\\cup B\\cap C\\setminus D", strand("k∈A∪B∩C∖D")],
    ["a lambda's arrow", "x\\mapsto x+1", strand("x↦x+1")],
    ["a partial derivative's ∂", "\\partial x\\partial y", strand("∂x∂y")],
    ["a prime", "f'", strand("f′")],
  ],
  reads: [
    ["  2 x  +  1 % a comment", strand("2x+1")],
    ["a-b", strand("a−b")],
    ["2*3", strand("2*3")],
    ["x\\le\\pi", strand("x≤π")],
    ["\\theta\\ne\\Omega", strand("θ≠Ω")],
    ["\\left(x\\right)", strand("(x)")],
    ["\\left\\{1,2\\right\\}", strand("{1,2}")],
    ["\\lvert x\\rvert", strand("|x|")],
    ["\\sin x", strand("sinx")],
    ["\\infty", strand("∞")],
    ["a\\,b\\quad c", strand("abc")],
  ],
});

test("symbols can be added, on top of the defaults", () => {
  const format = latex([
    defaultLatex({ symbols: { "\\degree": "°", "*": "⋅" } }),
  ]);
  expect(format.read("90\\degree*2\\times3").result).toEqual(strand("90°⋅2×3"));
});

test("a symbol doesn't replace a command another piece reads", () => {
  const format = latex([defaultLatex({ symbols: { "\\sqrt": "√" } })]);
  expect(format.read("\\sqrt2").result?.[0]?.type).toBe("radical");
});

// The writer and the reader each keep a table of commands, so a character
// the writer gives a command the reader lacks would not paste back. This
// writes each character in ASCII, Greek and the math blocks and reads back
// every one written as a command.
test("every character written as a command reads back as itself", () => {
  const format = latex();
  const blocks = [
    [0x21, 0x7e],
    [0x370, 0x3ff],
    [0x2000, 0x22ff],
  ] as const;
  const unread: string[] = [];
  let commands = 0;
  for (const [first, last] of blocks) {
    for (let code = first; code <= last; code++) {
      const beads = chars(String.fromCodePoint(code));
      const text = format.write(beads).result;
      if (!text.startsWith("\\")) continue;
      commands++;
      const { result } = format.read(text);
      if (JSON.stringify(result) !== JSON.stringify(beads)) unread.push(text);
    }
  }
  expect(unread).toEqual([]);
  expect(commands).toBeGreaterThan(60);
});
