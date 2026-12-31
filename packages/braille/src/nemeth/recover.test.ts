import { describe, expect, test } from "vitest";
import { bead, unread, type Strand } from "@bamboo-math/strands";
import { nemeth } from "@bamboo-math/braille";
import { frac, grid, options, root, strand, sub, sums } from "../fixtures.js";

const format = nemeth();
const recover = (text: string) =>
  format.read(text, { ...options, recover: true });
const left = (text: string) => bead(unread, { format: "nemeth", text });

describe("text with a problem gives what can be read", () => {
  test.each<[string, Strand]>([
    ["?1/2", strand(frac("1", "2"))],
    ["?1", strand(frac("1", ""))],
    ["x+?", strand("x+", frac("", ""))],
    ["?1#", strand(frac("1", ""))],
    [">x+1", strand(root("x+1"))],
    ["<3", strand(root("", "3"))],
    ['".,s%i .k #1', strand(sums("i=1"))],
    ["@,(#1 #2", strand(grid(["1", "2"]))],
    ["@,(#1 #2@,) @,(#3@,)", strand(grid(["1", "2"], ["3", ""]))],
    ["x]+1", strand("x", left("]"), "+1")],
    ["x+@", strand("x+", left("@"))],
    ["1/2", strand("1", left("/"), "2")],
  ])("%s", (text, beads) => {
    const { result, issues } = recover(text);
    expect(result).toEqual(beads);
    expect(issues).not.toEqual([]);
    expect(format.read(text, options).result).toBeUndefined();
  });
});

test("what couldn't be read is written back as it was", () => {
  const { result } = recover("x]⠬⠂");
  expect(format.write(result, options).result).toBe("⠭]⠬⠂");
});

describe("every start of an expression gives beads", () => {
  test.each([
    ',??x^2"+1/>y.]#,/3,#+#4_?1/2_#',
    '".,s%n .k #0<,=]a;n^2" .1: e^cos^^2 x"',
    '!;0^,="f(x)dx+"lim%x $o #0] sin x',
    "@,(x .k #1 =@,) @,(#3 ?4/5#@,)",
    ".,(x ,'if x .1 #0 .,(-x ,'otherwise.,)+1",
    ".,(x+y .k #4 .,(<3>x] .k #2",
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
  const { sourceMap } = format.read("⠭⠂⠬⠹⠒⠌⠆⠼", options);
  const all = [...sourceMap];
  for (const entry of all) all.push(...entry.parts);
  const rangeOf = (beads: Strand) =>
    all.find(({ result }) => JSON.stringify(result) === JSON.stringify(beads))
      ?.range;
  expect(rangeOf(strand("1"))).toMatchObject({ start: 1, end: 2 });
  expect(rangeOf(strand(frac("3", "2")))).toMatchObject({ start: 3, end: 8 });
  expect(rangeOf(strand("x", sub("1")))).toMatchObject({ start: 0, end: 2 });
});
