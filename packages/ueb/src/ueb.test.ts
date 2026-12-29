import { describe, expect, test } from "vitest";
import { toUnicodeBraille } from "@bamboo-math/braille";
import type { Strand } from "@bamboo-math/strands";
import { ueb } from "@bamboo-math/ueb";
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

const format = ueb();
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

// Every UEB example in docs/research/nemeth-ueb-rules.md is here. Those with
// spaces around signs of comparison, limits under and over an integral, and
// grids on several lines are read but not written.

describe("characters", () => {
  bothWays([
    ['x"6#a"7#e', strand("x+1=5")],
    ["#ab", strand("12")],
    ["#b;a", strand("2a")],
    ["#bx", strand("2x")],
    ['y"7"-#b', strand("y=−2")],
    ["x@>#j", strand("x>0")],
    ["#c4ad", strand("3.14")],
    ["#4e", strand(".5")],
    ["#c4", strand("3.")],
    ["#c4;a", strand("3.a")],
    ['#c4"6#4d', strand("3.+.4")],
    ["x#e", strand("x5")],
    ["#b4c4d", strand("2.3.4")],
    ['"<x1 y">', strand("(x,y)")],
    ['"<#a1 #b">', strand("(1,2)")],
    [".<#j.>", strand("[0]")],
    ["_<a_>", strand("{a}")],
    [",a,b", strand("AB")],
    ['.a"6.p.?', strand("α+πθ")],
    [",.d.k", strand("Δκ")],
    ["#a1 4441 n", strand("1,…,n")],
    ["#a;444", strand("1…")],
    ["n6", strand("n!")],
    ["#=", strand("∞")],
    ["#g.0", strand("7%")],
    ["_\\x_\\", strand("|x|")],
    ['#cj^j"6x', strand("30°+x")],
    ["x^e,r", strand("x∈R")],
    ["n\\o#=", strand("n→∞")],
    ['#e"-#c"7@:#c"-#e', strand("5−3≠3−5")],
    ['#c4i"8#d4a_9#af', strand("3.9×4.1≃16")],
  ]);
  alsoRead([
    ['x "7 #e', strand("x=5")],
    ["x @> #j", strand("x>0")],
    ["x @< #j", strand("x<0")],
    ['#c "6 #e "7 #h', strand("3+5=8")],
    [";;;n \\o #j;'", strand("n→0")],
    [";x;y", strand("xy")],
    [",,ab", strand("AB")],
    ["#aj1jjj", strand("10,000")],
    ['"<x1y">', strand("(x,y)")],
  ]);
});

describe("function names", () => {
  bothWays([
    ["sin x", strand("sinx")],
    ["a cos y", strand("acosy")],
    ["sin#cj", strand("sin30")],
    ["#ctan#de^j", strand("3tan45°")],
    ["#d;cos#ex", strand("4cos5x")],
    ["sin.?", strand("sinθ")],
    ["sin,a", strand("sinA")],
    ['log"<x"6y">', strand("log(x+y)")],
    ["sin cos y", strand("sincosy")],
    ["cos9#bx", strand("cos", sup("2"), "x")],
    ["log5#b;a", strand("log", sub("2"), "a")],
    ["e9<sin x>", strand("e", sup("sinx"))],
    ["sin(x./#b)", strand("sin", frac("x", "2"))],
  ]);
  alsoRead([["sinx", strand("sinx")]]);
});

describe("fractions", () => {
  bothWays([
    ["#a/b", strand(frac("1", "2"))],
    ["#a4e/b", strand(frac("1.5", "2"))],
    ['(x"6#a./#b)', strand(frac("x+1", "2"))],
    ["(x9#b./#b)", strand(frac(strand("x", sup("2")), "2"))],
    ["(#a/b./#c)", strand(frac(strand(frac("1", "2")), "3"))],
    ["(a./((b./c)./d))", strand(frac("a", frac(frac("b", "c"), "d")))],
    ["#c#a/b", strand("3", frac("1", "2"))],
    ["#a/b;c", strand(frac("1", "2"), "c")],
    ["#a/b#c", strand(frac("1", "2"), "3")],
    ["($#d:./#b)", strand(frac("", "2"))],
    ["($#d:./$#d:)", strand(frac("", ""))],
    ['(@d./@dx)f"<x1 y">', strand(frac("∂", "∂x"), "f(x,y)")],
  ]);
  alsoRead([
    ["(#a./#b)", strand(frac("1", "2"))],
    ["($#d./#b)", strand(frac("", "2"))],
    ["(./#b)", strand(frac("", "2"))],
    ["(./)", strand(frac("", ""))],
  ]);
});

describe("scripts", () => {
  bothWays([
    ["x9#b", strand("x", sup("2"))],
    ['x9#b"6#a', strand("x", sup("2"), "+1")],
    ['x9<n"6#a>', strand("x", sup("n+1"))],
    ["x5#a", strand("x", sub("1"))],
    ["x5n", strand("x", sub("n"))],
    ["x5<i1j>", strand("x", sub("i,j"))],
    ["x5<#a1#b>", strand("x", sub("1,2"))],
    ["x5#a9#b", strand("x", both("1", "2"))],
    ["e9<x9#b>", strand("e", sup(strand("x", sup("2"))))],
    ['#b9<"-#a>', strand("2", sup("−1"))],
    ["x9#a/b", strand("x", sup(frac("1", "2")))],
    ["x9(a./b)", strand("x", sup(frac("a", "b")))],
    ["x9%y+", strand("x", sup(root("y")))],
    ['x9"<a"6b">', strand("x", sup("(a+b)"))],
    ['x9<"<a">"<b">>', strand("x", sup("(a)(b)"))],
    ['x9"<"<a">b">', strand("x", sup("((a)b)"))],
    ["x9,.d", strand("x", sup("Δ"))],
    ["x9ny", strand("x", sup("n"), "y")],
    ["x9#b#c", strand("x", sup("2"), "3")],
    ["x9$#d:", strand("x", sup(""))],
    ["x5$#d:9$#d:", strand("x", both("", ""))],
    ["a9n;5m", strand("a", sup("n"), sub("m"))],
    ["a5m;9n", strand("a", sub("m"), sup("n"))],
    ['"<,c,o5#c">5#b', strand("(CO", sub("3"), ")", sub("2"))],
  ]);
  alsoRead([
    ["x9<#b>", strand("x", sup("2"))],
    ["x9#b5#a", strand("x", both("1", "2"))],
    ["x9", strand("x", sup(""))],
    ["x9sin y", strand("x", sup("s"), "iny")],
    ["x9;n", strand("x", sup("n"))],
  ]);
});

describe("radicals", () => {
  bothWays([
    ["%x+", strand(root("x"))],
    ['%x9#b"6#a+', strand(root(strand("x", sup("2"), "+1")))],
    ["%9#cx+", strand(root("x", "3"))],
    ["%9na+", strand(root("a", "n"))],
    ["%9<mn>xy+", strand(root("xy", "mn"))],
    ["%9#c;a+", strand(root("a", "3"))],
    ["%%x++", strand(root(root("x")))],
    ["%$#d:+", strand(root(""))],
    ["%;9#bx+", strand(root(strand(sup("2"), "x")))],
  ]);
  alsoRead([["%+", strand(root(""))]]);
});

describe("signs with limits", () => {
  bothWays([
    [',.s.5<i"7#a>.9ni', strand(sums("i=1", "n"), "i")],
    [",.p.5k", strand(prod("k"))],
    [",.s.9n", strand(sums(undefined, "n"))],
    [",.si", strand(sums(), "i")],
    [",.s;9#b", strand(sums(), sup("2"))],
    ['!5a9bf"<x">dx', strand(int("a", "b"), "f(x)dx")],
    ['!f"<x">dx', strand(int(), "f(x)dx")],
    ['lim.5<x\\o#j>f"<x">', strand(lim("x→0"), "f(x)")],
    ["lim x", strand(lim(), "x")],
    ["#clim x", strand("3", lim(), "x")],
    ["#b;a lim x", strand("2a", lim(), "x")],
    ["e9<,.s.5i.9n>", strand("e", sup(sums("i", "n")))],
  ]);
  alsoRead([
    ['!.5a.9bf"<x">dx', strand(int("a", "b"), "f(x)dx")],
    [",.s5k9n", strand(sums("k", "n"))],
    ["lim5<x\\o#j> x", strand(lim("x→0"), "x")],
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
    [",.<#a #b,.> ,.<#c #d,.>", twos],
    [",.<#a,.>,.<#b,.>", strand(grid(["1"]), grid(["2"]))],
    [',.<x9#b $#d:,.>"6x', strand(grid([strand("x", sup("2")), ""]), "+x")],
    [',.<x"7#a "<a1 b">,.>', strand(grid(["x=1", "(a,b)"]))],
    [",.<sin x y,.>", strand(grid(["sinx", "y"]))],
    [",.<sin; y,.>", strand(grid(["sin", "y"]))],
    [",.<x;cos y #a,.>", strand(grid(["xcosy", "1"]))],
    ["x9<,.<#a,.>>", strand("x", sup(grid(["1"])))],
    [',_<x"6y"7#d ,_<#bx"-y"7#e', pair],
    [',_<a"7b,_>"6x', strand(equations("a=b"), "+x")],
    ['(,_<a"7b./#b)', strand(frac(equations("a=b"), "2"))],
    [',_<x if x@>#j ,_<"-x if x@<#j', absolute],
    [",_<#a1 x@>#j", strand(cases(",", [["1", "x>0"]]))],
    [",_<#a2 x@>#j", strand(cases(";", [["1", "x>0"]]))],
    [",_<#a x@>#j", strand(cases("space", [["1", "x>0"]]))],
    [
      ",_<#a if x@>#j ,_<#j otherwise",
      strand(cases("if", [["1", "x>0"]], "0")),
    ],
    [
      'f"<x">"7,_<x9#b if "<a1 b"> ,_<$#d: if $#d:,_>"6#a',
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
    [",.<#a #b,.>\n,.<#c #d,.>", twos],
    [",.<#a #b,.>_ ,.<#c #d,.>", twos],
    [",.<#a #b ⣍#c #d,.>", twos],
    [',_<x"6y "7 #d\n,_<#bx"-y "7 #e', pair],
    [',_<x"6y"7#d,_> ,_<#bx"-y"7#e,_>', pair],
    [',_<x if x @> #j\n,_<"-x if x @< #j', absolute],
  ]);
});

test("the text is respelled as Unicode braille, and can be copied as ASCII", () => {
  expect(format.respell("X9#B")).toBe("⠭⠔⠼⠃");
  expect(format.otherSpelling?.spell("⠭⠔⠼⠃")).toBe("x9#b");
});

test("a character UEB has no cells for is itself", () => {
  const beads = strand("é+𝕏");
  expect(write(beads).result).toBe("é⠐⠖𝕏");
  expect(read("é⠐⠖𝕏").result).toEqual(beads);
});

test("nothing is an empty strand", () => {
  expect(write([]).result).toBe("");
  expect(read("").result ?? []).toEqual([]);
});
