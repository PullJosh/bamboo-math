import { describe, expect, test } from "vitest";
import type { Strand } from "@bamboo-math/strands";
import { nemeth } from "@bamboo-math/braille";
import {
  both,
  cases,
  equations,
  frac,
  grid,
  options,
  root,
  strand,
  sub,
  sums,
  sup,
} from "../fixtures.js";
import { comparisons, letters, operations, signs } from "./table.js";

// Beads written in Nemeth read back as the same beads. `nemeth.test.ts` has
// what they're written as; what comes back changed is listed at the end.

const format = nemeth();
const again = (beads: Strand) =>
  format.read(format.write(beads, options).result, options).result;

const characters = [
  ..."abcxyzABCXYZαβγδεζηθικλμνξοπρστυφχψωΓΔΘΛΞΠΣΦΨΩ",
  ..."=≠<>≤≥≮≯≈∼≃≅≡≢∈∉∋⊂⊃⊆⊇⊄⊅∝→←↔⇒⇐⇔",
  ..."+−±∓×⋅∗÷/∖∘∩∪∧∨",
  ..."()[]{}⟨⟩⌈⌉⌊⌋|‖∥⊥∠△!′%∞∂∇∅∀∃∴&@$£¢¥ℏ;:?",
  ..."0123456789.,…°",
].filter((character) => character !== "Σ" && character !== "Π");

describe("every character", () => {
  test("is in the list if Nemeth has cells for it", () => {
    for (const character of characters) {
      const isOwn =
        [letters, comparisons, operations, signs].some(
          (table) => table.cellsOf(character) !== undefined,
        ) || /[\d.,…°]/.test(character);
      expect(isOwn, character).toBe(true);
    }
  });

  test("comes back between letters", () => {
    for (const character of characters) {
      const beads = strand(`x${character}y`);
      expect(again(beads), character).toEqual(beads);
    }
  });

  // Thousands of pairs, which take CI longer than the usual 5 seconds.
  test("comes back beside every other", { timeout: 60_000 }, () => {
    for (const first of characters) {
      for (const second of characters) {
        if (first + second === "°°") continue;
        const beads = strand(`x${first}${second}y`);
        expect(again(beads), first + second).toEqual(beads);
      }
    }
  });

  test("comes back in a script and in a fraction", () => {
    for (const character of characters) {
      const inner = strand(`x${character}y`);
      const beads = strand("a", sup(inner), frac(inner, inner));
      expect(again(beads), character).toEqual(beads);
    }
  });
});

describe("beads inside beads", () => {
  test.each<[string, Strand]>([
    ["a sum in an exponent", strand("e", sup(strand(sums("i=1", "n"), "i")))],
    ["a root in an index", strand(root("x", strand("n", sup("2"))))],
    [
      "a grid with functions at the ends of entries",
      strand(grid(["sin", "x="], ["log", "2"])),
    ],
    [
      "cases whose parts end in functions",
      strand(cases("space", [["sin", "x>sin"]], "cos"), "+1"),
    ],
    [
      "systems in the entries of a grid",
      strand(grid([equations("a=b", "c=d"), equations("e=f")], ["1", "2"])),
    ],
    [
      "a fraction of fractions in a row",
      strand(equations(strand(frac(frac("1", "x"), frac("x", "2")), "=1"))),
    ],
    [
      "scripts on every kind of base",
      strand(
        frac("1", "2"),
        sup("3"),
        root("x"),
        sub("n"),
        grid(["1"]),
        both("a", "b"),
        "(x)",
        sup("4"),
      ),
    ],
  ])("%s", (_, beads) => {
    expect(again(beads)).toEqual(beads);
  });
});

describe("beads that read back changed", () => {
  test.each<[string, Strand, Strand]>([
    ["a sigma is the sign for a sum", strand("Σ"), strand(sums())],
    ["variants have no cells of their own", strand("ϑ+ϕ"), strand("θ+φ")],
    ["one sign for times", strand("x·y"), strand("x⋅y")],
    ["one sign for minus", strand("x-y"), strand("x−y")],
    ["one sign for primes", strand("x'"), strand("x′")],
    ["€ has the cells of ∈", strand("x€"), strand("x∈")],
    [
      "two signs for degrees are one script",
      strand("x°°"),
      strand("x", sup("∘∘")),
    ],
    ["spaces say nothing", strand("x y"), strand("xy")],
    [
      "an equals sign with nothing to compare is a kappa",
      strand("x=="),
      strand("x=κ"),
    ],
    [
      "in a grid, a kappa alone is spaced as an equals sign is",
      strand(grid(["1", "κ", "2"])),
      strand(grid(["1=2"])),
    ],
    [
      "the rows of cases inside a row are rows like any other",
      strand(equations("a=b", strand("x=", equations("c=d", "e=f")))),
      strand(equations("a=b", "x=", "c=d", "e=f")),
    ],
  ])("%s", (_, beads, expected) => {
    expect(again(beads)).toEqual(expected);
  });
});
