import { describe, expect, test } from "vitest";
import { bead, unread, type Strand } from "@bamboo-math/strands";
import { ueb } from "@bamboo-math/braille";
import {
  frac,
  grid,
  options,
  root,
  strand,
  sub,
  sums,
  sup,
} from "../fixtures.js";

const format = ueb();
const recover = (text: string) =>
  format.read(text, { ...options, recover: true });
const left = (text: string) => bead(unread, { format: "ueb", text });

describe("text with a problem gives what can be read", () => {
  test.each<[string, Strand]>([
    ["(x./#b", strand(frac("x", "2"))],
    ["(x", strand(frac("x", ""))],
    ['x"6(', strand("x+", frac("", ""))],
    ["(x)", strand(frac("x", ""))],
    ['%x"6#a', strand(root("x+1"))],
    ["%9#c", strand(root("", "3"))],
    ["%9<mn", strand(root("", "mn"))],
    ["sin9<n", strand("sin", sup("n"))],
    ['x9<n"6#a', strand("x", sup("n+1"))],
    [',.s.5<i"7#a', strand(sums("i=1"))],
    [",.<#a #b", strand(grid(["1", "2"]))],
    [",.<#a #b,.> ,.<#c,.>", strand(grid(["1", "2"], ["3", ""]))],
    ['x+"6#a', strand("x", left("+"), "+1")],
    ['x"6@', strand("x+", left("@"))],
    ["x/#b", strand("x", left("/"), "2")],
  ])("%s", (text, beads) => {
    const { result, issues } = recover(text);
    expect(result).toEqual(beads);
    expect(issues).not.toEqual([]);
    expect(format.read(text, options).result).toBeUndefined();
  });
});

test("what couldn't be read is written back as it was", () => {
  const { result } = recover("x+⠐⠖⠼⠁");
  expect(format.write(result, options).result).toBe("⠭+⠐⠖⠼⠁");
});

describe("every start of an expression gives beads", () => {
  test.each([
    '((x9#b"6#a./%y+)./#c)"6#d#a/b',
    ',.s.5<n"7#j>.9#=a5n9#b@>e9<cos9#bx>',
    '!5#j9#=f"<x">dx"6lim.5<x\\o#j>sin x',
    ',.<x"7#a $#d:,.> ,.<#c #d/e,.>',
    ',_<x if x@>#j ,_<"-x otherwise,_>"6#a',
    ',_<x"6y"7#d ,_<%9#cx+"7#b',
  ])("%s", (text) => {
    for (let end = 0; end <= text.length; end++) {
      const { result } = recover(text.slice(0, end));
      expect(result, text.slice(0, end)).toBeInstanceOf(Array);
      // And what they're written as reads back as the same.
      const again = format.write(result, options).result;
      expect(recover(again).result, text.slice(0, end)).toEqual(result);
    }
  });
});

test("ranges count characters of the text", () => {
  const { sourceMap } = format.read("⠭⠢⠼⠁⠐⠖⠼⠃⠌⠉", options);
  const all = [...sourceMap];
  for (const entry of all) all.push(...entry.parts);
  const rangeOf = (beads: Strand) =>
    all.find(({ result }) => JSON.stringify(result) === JSON.stringify(beads))
      ?.range;
  expect(rangeOf(strand(sub("1")))).toMatchObject({ start: 1, end: 4 });
  expect(rangeOf(strand(frac("2", "3")))).toMatchObject({ start: 6, end: 10 });
  expect(rangeOf(strand("3"))).toMatchObject({ start: 9, end: 10 });
});
