import { describe, expect, test } from "vitest";
import {
  toBrailleAscii,
  toUnicodeBraille,
  tokenizeBraille,
} from "@bamboo-math/braille";

describe("Braille ASCII and Unicode braille", () => {
  test.each([
    ["?1/2#", "⠹⠂⠌⠆⠼"],
    ["x^2 .k #4", "⠭⠘⠆⠀⠨⠅⠀⠼⠲"],
    ["abcdefghijklmnopqrstuvwxyz", "⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞⠥⠧⠺⠭⠽⠵"],
    ["1234567890", "⠂⠆⠒⠲⠢⠖⠶⠦⠔⠴"],
    ["!\"#$%&'()*+,-./:;<=>?@[\\]^_", "⠮⠐⠼⠫⠩⠯⠄⠷⠾⠡⠬⠠⠤⠨⠌⠱⠰⠣⠿⠜⠹⠈⠪⠳⠻⠘⠸"],
  ])("%s", (ascii, unicode) => {
    expect(toUnicodeBraille(ascii)).toBe(unicode);
    expect(toBrailleAscii(unicode)).toBe(ascii);
  });

  test("capitals, and the characters other tables use, are the same cells", () => {
    expect(toUnicodeBraille("X~2{`|}")).toBe(toUnicodeBraille("x^2[@\\]"));
  });

  test("what isn't braille stays, in its place", () => {
    expect(toUnicodeBraille("é1𝕏⠂⣍")).toBe("é⠂𝕏⠂⣍");
    expect(toBrailleAscii("é⠂⣍")).toBe("é1⣍");
  });
});

test("a token is a cell, however it's written, and a run of spaces is one", () => {
  expect(tokenizeBraille("X⠂ \n⠀é")).toEqual([
    { value: "x", start: 0, end: 1 },
    { value: "1", start: 1, end: 2 },
    { value: " ", start: 2, end: 5 },
    { value: "é", start: 5, end: 6 },
  ]);
});
