import { describe, expect, test } from "vitest";
import { bead, subsup, type Bead, type Strand } from "@math-libraries/strands";
import { charOf } from "./strand-helpers.js";
import { chars } from "./fixtures/index.js";
import { caret } from "./fixtures/scenarios.js";
import { fixtureConfig } from "./fixtures/plugin.js";
import { parseContents } from "./parsing.js";
import { replaceNode } from "./replace-node.js";
import { createState } from "./state.js";

const parse = (root: Strand) => parseContents(root, fixtureConfig);

/** `base^x`, with `base` written in chars. */
const power = (base: string): Bead[] => [
  ...chars(base),
  bead(subsup, {}, { sup: chars("x"), sub: null }),
];

/** A strand as text, with `^x` for an exponent of x. */
const text = (strand: Strand): string =>
  strand.map((b) => (b.type === "subsup" ? "^x" : charOf(b))).join("");

/** The structs path of the number node whose beads start at `gap`. */
function numberAt(root: Strand, gap: number) {
  return parse(root)!.nodeAround({ path: [], gap: gap + 1 })!.path;
}

describe("replaceNode", () => {
  test.each<[string, Bead[], number, string, boolean, string]>([
    ["a number stays as it is", chars("2+3"), 2, "4", false, "2+4"],
    ["a base takes brackets", power("2"), 0, "−3", false, "(−3)^x"],
    ["a factorial's operand too", chars("3!"), 0, "−1", false, "(−1)!"],
    ["a product's factor doesn't", chars("2·3"), 2, "−1", false, "2·−1"],
    ["inside brackets already", power("(−3)"), 1, "2", false, "(2)^x"],
    ["after + without flipping", chars("2+3"), 2, "−1", false, "2+−1"],
    ["after + flips to −", chars("2+3"), 2, "−1", true, "2−1"],
    ["a subtracted number flips to +", chars("2−3"), 1, "1", true, "2+1"],
    ["a subtracted number stays negative", chars("2−3"), 1, "−1", true, "2−1"],
    [
      "a flip never changes what it means",
      power("x−3"),
      2,
      "−3",
      true,
      "x−(−3)^x",
    ],
  ])("%s", (_, root, gap, beads, flipOperator, expected) => {
    const replaced = replaceNode(
      createState(root),
      numberAt(root, gap),
      chars(beads),
      parse,
      { flipOperator },
    );
    expect(replaced && text(replaced.root)).toBe(expected);
  });

  test("takes no action when no way of writing it means the same", () => {
    // Without flipping, 1 can't be the second term of 2−3: 21 and 2(1)
    // mean something else.
    const root = chars("2−3");
    expect(
      replaceNode(createState(root), numberAt(root, 1), chars("1"), parse),
    ).toBeUndefined();
  });

  test("keeps the caret where it was", () => {
    const state = { ...createState(chars("2+3+x")), selection: caret(5) };
    const replaced = replaceNode(state, ["args", 1], chars("−1"), parse, {
      flipOperator: true,
    });
    expect(text(replaced!.root)).toBe("2−1+x");
    expect(replaced!.selection).toEqual(caret(5));
  });
});
