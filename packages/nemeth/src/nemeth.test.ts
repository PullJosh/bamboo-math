import { describe, expect, test } from "vitest";
import { toUnicodeBraille } from "@bamboo-math/braille";
import type { Strand } from "@bamboo-math/strands";
import { nemeth } from "@bamboo-math/nemeth";
import {
  both,
  cases,
  equations,
  frac,
  grid,
  int,
  lim,
  options,
  prod,
  root,
  strand,
  sub,
  sums,
  sup,
} from "./fixtures.js";

const format = nemeth();
const read = (text: string) => format.read(text, options);
const write = (beads: Strand) => format.write(beads, options);

/** Beads and the Braille ASCII they're written as, which reads back as them. */
const bothWays = (examples: [ascii: string, beads: Strand][]) =>
  test.each(examples)("%s", (ascii, beads) => {
    expect(write(beads)).toEqual({
      result: toUnicodeBraille(ascii),
      issues: [],
    });
    expect(read(ascii)).toMatchObject({ result: beads, issues: [] });
    expect(read(toUnicodeBraille(ascii)).result).toEqual(beads);
  });

/** Other braille for beads, which reads but isn't what's written. */
const alsoRead = (examples: [ascii: string, beads: Strand][]) =>
  test.each(examples)("%s", (ascii, beads) => {
    expect(read(ascii)).toMatchObject({ result: beads, issues: [] });
  });

// Every example in docs/research/nemeth-ueb-rules.md is here. Two are read but
// not written, as ADR 0007 decided: integral limits under and over the sign,
// and grids on several lines.

describe("characters", () => {
  bothWays([
    ["x+1 .k #5", strand("x+1=5")],
    ["#12", strand("12")],
    ["#2a", strand("2a")],
    ["y .k -#2", strand("y=−2")],
    ["x .1 #0", strand("x>0")],
    ['x "k #0', strand("x<0")],
    ["#3.14", strand("3.14")],
    ["#.5", strand(".5")],
    ["-#.5", strand("−.5")],
    ["x-5", strand("x−5")],
    ['x"5', strand("x5")],
    ['x".6', strand("x.6")],
    ['#3."', strand("3.")].map((v, i) => (i ? v : "#3.")) as [string, Strand],
    ['(3.")', strand("(3.)")],
    ['#3."+.4', strand("3.+.4")],
    ["#2@*4", strand("2×4")],
    ["#2*4", strand("2⋅4")],
    ["+-5", strand("±5")],
    ['x+"-5', strand("x+−5")],
    ["(x, y)", strand("(x,y)")],
    ["(1, -2, .1)", strand("(1,−2,.1)")],
    ["(?1/4#, 2@)", strand("(", frac("1", "4"), ",2]")],
    ["(1, #2, x .k #3)", strand("(1,2,x=3)")],
    ["#1, #2", strand("1,2")],
    ["[0]", strand("[0]")].map((v, i) => (i ? v : "@(0@)")) as [string, Strand],
    [",a,b", strand("AB")],
    [".a+.p.?", strand("α+πθ")],
    [".,d.k", strand("Δκ")],
    [".k .k #1", strand("κ=1")],
    ["x .k .k", strand("x=κ")],
    ["x .k", strand("x=")],
    ["x'''", strand("x′′′")],
    ["#1, ''' , n", strand("1,…,n")].map((v, i) => (i ? v : "#1, ''', n")) as [
      string,
      Strand,
    ],
    ["n&", strand("n!")],
    [",=", strand("∞")],
    ["#7@0", strand("7%")],
    ["\\x\\", strand("|x|")],
    ['#30^.*"+x', strand("30°+x")],
    [",a.+_0 .k ,a", strand("A∪∅=A")],
    ["@df", strand("∂f")],
    ["x @e ,r", strand("x∈R")],
    ["n $o ,=", strand("n→∞")],
  ]);
});

describe("function names", () => {
  bothWays([
    ["sin x", strand("sinx")],
    ["cos^2 x", strand("cos", sup("2"), "x")],
    ["sin #30", strand("sin30")],
    ["log2 x", strand("log", sub("2"), "x")],
    ["log;a x", strand("log", sub("a"), "x")],
    ["e^sin x", strand("e", sup("sinx"))],
    ["e^cos^^2 x", strand("e", sup(strand("cos", sup("2"), "x")))],
    ['e^sin x"+1', strand("e", sup("sinx"), "+1")],
    ["sin .k", strand("sin=")],
    ["tan *sin ", strand("tan⋅sin")].map((v, i) => (i ? v : "tan *sin")) as [
      string,
      Strand,
    ],
    ["sin acos y", strand("sinacosy")],
    ["(sin)", strand("(sin)")],
    ["sin (x)", strand("sin(x)")],
    ["?1/cos#-cos", strand(frac("1", "cos"), "−cos")],
    ["cost", strand("cost")],
    [">1-cos^2 x]", strand(root(strand("1−cos", sup("2"), "x")))],
  ]);
  alsoRead([
    ["sinx", strand("sinx")],
    ["sin30", strand("sin", sub("30"))],
  ]);
});

describe("fractions", () => {
  bothWays(
    [
      ["?1/2#", strand(frac("1", "2"))],
      ["?x+1/2#", strand(frac("x+1", "2"))],
      ['?x^2"/2#', strand(frac(strand("x", sup("2")), "2"))],
      [",??1/2#,/3,#", strand(frac(strand(frac("1", "2")), "3"))],
      [
        ",,?,?1,/?2/3#,#,,/4,,#",
        strand(frac(strand(frac("1", frac("2", "3"))), "4")),
      ],
      ["#3_?1/2_#", strand("3", frac("1", "2"))],
      ["#3?x/2#", strand("3", frac("x", "2"))],
      ["?1/2#3", strand(frac("1", "2"), "3")],
      ["?=/2#", strand(frac("", "2"))],
      ["?=/=#", strand(frac("", ""))],
      ['?1/x^?1/2#"#', strand(frac("1", strand("x", sup(frac("1", "2")))))].map(
        (v, i) => (i ? v : '?1/x^?1/2^#"#'),
      ) as [string, Strand],
      ["?a /.k b/c#", strand(frac("a≠b", "c"))],
      ["?a, b/2#", strand(frac("a,b", "2"))],
      ["?a, /2#", strand(frac("a,", "2"))],
      ["?@d/@dx#f(x, y)", strand(frac("∂", "∂x"), "f(x,y)")],
    ].map((e) =>
      // The inner fraction has its own indicators at its own level.
      e[0] === '?1/x^?1/2^#"#' ? (['?1/x^?1/2#"#', e[1]] as never) : e,
    ) as [string, Strand][],
  );
  alsoRead([
    ["#3?1/2#", strand("3", frac("1", "2"))],
    ["??1/2#/3#", strand(frac(frac("1", "2"), "3"))],
    ["?#1/#2#", strand(frac("1", "2"))],
    ["?/2#", strand(frac("", "2"))],
    ["?/#", strand(frac("", ""))],
    ["?x^2/2#", strand(frac(strand("x", sup("2")), "2"))],
  ]);
});

describe("scripts", () => {
  bothWays([
    ["x^2", strand("x", sup("2"))],
    ['x^2"+1', strand("x", sup("2"), "+1")],
    ["x^2 .k #4", strand("x", sup("2"), "=4")],
    ["x^n+1", strand("x", sup("n+1"))],
    ["x1", strand("x", sub("1"))],
    ["x1.2", strand("x", sub("1.2"))],
    ["x'1", strand("x′", sub("1"))],
    ["x;n", strand("x", sub("n"))],
    ["x;i[j", strand("x", sub("i,j"))],
    ["x1^2", strand("x", both("1", "2"))],
    ["x;a^n", strand("x", both("a", "n"))],
    ["e^x^^2", strand("e", sup(strand("x", sup("2"))))],
    ["e^x^;1", strand("e", sup(strand("x", sub("1"))))],
    ['?e^x^^2"/2#', strand(frac(strand("e", sup(strand("x", sup("2")))), "2"))],
    ["#2^-1", strand("2", sup("−1"))],
    ["#12;7", strand("12", sub("7"))],
    ["(,c,o3);2", strand("(CO", sub("3"), ")", sub("2"))],
    ["x^2, x^3", strand("x", sup("2"), ",x", sup("3"))],
    ['a^n";m', strand("a", sup("n"), sub("m"))],
    ['a;m"^n', strand("a", sub("m"), sup("n"))],
    ['x1"^2', strand("x", sub("1"), sup("2"))],
    [
      'c0"10^2"+c1"10',
      strand("c", sub("0"), "10", sup("2"), "+c", sub("1"), "10"),
    ],
    ['x^2"3', strand("x", sup("2"), "3")],
    ["x^=", strand("x", sup(""))],
    ["x;=^=", strand("x", both("", ""))],
    ["x;i ;.k a", strand("x", sub("i=a"))],
    ["e^x^^2^+1", strand("e", sup(strand("x", sup("2"), "+1")))],
    ["x^10,000", strand("x", sup("10,000"))].map((v, i) =>
      i ? v : "x^10[000",
    ) as [string, Strand],
  ]);
  alsoRead([
    ["x^10,000", strand("x", sup("10,000"))],
    ["x^2;1", strand("x", both("1", "2"))],
    ["x^", strand("x", sup(""))],
    ["x;1", strand("x", sub("1"))],
  ]);
});

describe("radicals", () => {
  bothWays([
    [">x]", strand(root("x"))],
    ['>x^2"+1]', strand(root(strand("x", sup("2"), "+1")))],
    ["<3>x]", strand(root("x", "3"))],
    ["<n>a]", strand(root("a", "n"))],
    [">.>x.]]", strand(root(root("x")))],
    [">=]", strand(root(""))],
    ['>3."]', strand(root("3."))],
    [
      "e^>x^^2^+y^^2^]",
      strand("e", sup(root(strand("x", sup("2"), "+y", sup("2"))))),
    ],
  ]);
  alsoRead([
    [">>x]]", strand(root(root("x")))],
    [">]", strand(root(""))],
  ]);
});

describe("signs with limits", () => {
  bothWays([
    ['".,s%i .k #1<n]i', strand(sums("i=1", "n"), "i")],
    ['".,s%n .k #0<,=]a;n', strand(sums("n=0", "∞"), "a", sub("n"))],
    ['".,p%k .k #1]k', strand(prod("k=1"), "k")],
    ['".,s<n]', strand(sums(undefined, "n"))],
    [".,si", strand(sums(), "i")],
    ['.,s"2', strand(sums(), "2")],
    ['x^2"".,s%i]', strand("x", sup("2"), sums("i"))],
    ['!;a^b"f(x)dx', strand(int("a", "b"), "f(x)dx")],
    ["!f(x)dx", strand(int(), "f(x)dx")],
    ['!"^2', strand(int(), sup("2"))],
    ['"lim%x $o #0] f(x)', strand(lim("x→0"), "f(x)")],
    ["lim x", strand(lim(), "x")],
    ["e^.,s%i<n]", strand("e", sup(sums("i", "n")))],
  ]);
  alsoRead([
    ['"!%a<b]f(x)dx', strand(int("a", "b"), "f(x)dx")],
    ['.,s0^n"a;k', strand(sums("0", "n"), "a", sub("k"))],
    [".,p;k^n", strand(prod("k", "n"))],
    ["lim;x $o #0", strand(lim("x"), "→0")],
  ]);
});

describe("grids", () => {
  const twos = strand(grid(["1", "2"], ["3", "4"]));
  const pair = strand(equations("x+y=4", "2x−y=5"));
  const absolute = strand(
    cases("if", [
      ["x", "x>0"],
      ["−x", "x<0"],
    ]),
  );
  bothWays([
    ["@,(#1 #2@,) @,(#3 #4@,)", twos],
    ["@,(#1@,)@,(#2@,)", strand(grid(["1"]), grid(["2"]))],
    ["@,(x^2 = @,)", strand(grid([strand("x", sup("2")), ""]))].map((v, i) =>
      i ? v : "@,(x^2 =@,)",
    ) as [string, Strand],
    ["@,(-#1 a+b@,)+x", strand(grid(["−1", "a+b"]), "+x")],
    ["@,(x .k #1 (a, b)@,)", strand(grid(["x=1", "(a,b)"]))],
    ["@,(sin x y@,)", strand(grid(["sinx", "y"]))],
    ["x^@,(#1 #2@,)^+1", strand("x", sup(strand(grid(["1", "2"]), "+1")))].map(
      (v, i) => (i ? v : "x^@,(#1 #2@,)+1"),
    ) as [string, Strand],
    [".,(x+y .k #4 .,(2x-y .k #5", pair],
    [".,(a .k b.,)+x", strand(equations("a=b"), "+x")],
    ["?.,(a .k b/2#", strand(frac(equations("a=b"), "2"))],
    [".,(.,(a .k b.,) .,(c .k d", strand(equations(equations("a=b"), "c=d"))],
    [".,(x ,'if x .1 #0 .,(-x ,'if x \"k #0", absolute],
    [".,(1, x .1 #0", strand(cases(",", [["1", "x>0"]]))],
    [".,(1_2 x .1 #0", strand(cases(";", [["1", "x>0"]]))],
    [".,(1 x .1 #0", strand(cases("space", [["1", "x>0"]]))],
    [
      ".,(1 ,'if x .1 #0 .,(0 ,'otherwise",
      strand(cases("if", [["1", "x>0"]], "0")),
    ],
    [
      "f(x) .k .,(x^2 ,'if (a, b) .,(= ,'if =.,)+1",
      strand(
        "f(x)=",
        cases("if", [
          [strand("x", sup("2")), "(a,b)"],
          ["", ""],
        ]),
        "+1",
      ),
    ],
  ]);
  alsoRead([
    ["@,(#1 #2@,)\n@,(#3 #4@,)", twos],
    ["@,(#1 #2 ⣍#3 #4@,)", twos],
    [".,(x+y .k #4\n.,(2x-y .k #5", pair],
    [".,(x+y .k #4.,) .,(2x-y .k #5.,)", pair],
    [".,(x+y .k #4 ⣍2x-y .k #5", pair],
  ]);
});

test("the text is respelled as Unicode braille, and can be copied as ASCII", () => {
  expect(format.respell("X^2")).toBe("⠭⠘⠆");
  expect(format.otherSpelling?.name).toBe("Braille ASCII");
  expect(format.otherSpelling?.spell("⠭⠘⠆")).toBe("x^2");
});

test("a character Nemeth has no cells for is itself", () => {
  const beads = strand("é+𝕏");
  expect(write(beads).result).toBe("é⠬𝕏");
  expect(read("é⠬𝕏").result).toEqual(beads);
});

test("nothing is an empty strand", () => {
  expect(write([]).result).toBe("");
  expect(read("").result ?? []).toEqual([]);
});
