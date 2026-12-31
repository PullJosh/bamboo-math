import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, piecewise } from "@bamboo-math/strands";
import { defineUebPiece, defineUebWriter } from "../format.js";
import type { UebPart, UebText } from "../parts.js";
import type { UebParselet } from "../reading.js";
import { parseRows } from "./cases.js";

const piecewiseParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    const rows = parseRows(reader);
    const first = rows?.find(({ separator }) => separator);
    const otherwise = rows?.at(-1)?.isOtherwise ? rows.pop()!.value : null;
    if (!rows || (!first && otherwise === null)) return undefined;
    const cases = rows.map(({ value, condition = [] }) => ({
      value,
      condition,
    }));
    const separator = first?.separator ?? "if";
    return [bead(piecewise, { separator }, { cases, otherwise })];
  },
});

/** What goes between a value and its condition. */
const separators: Record<string, UebPart[]> = {
  ",": [{ kind: "separator", cells: "1 " }],
  ";": [{ kind: "separator", cells: "2 " }],
  space: [{ kind: "separator", cells: " " }],
  if: [{ kind: "separator", cells: " if " }],
};

/**
 * Converts piecewise functions to and from Unified English Braille (UEB). A
 * piecewise function is a list of values, each with the condition it's for.
 * It's one of the pieces that make up {@link defaultUeb}, which {@link ueb}
 * uses by default, so you only need it if you're choosing the pieces yourself,
 * as in `ueb([symbolsUeb(), piecewiseUeb()])`.
 *
 * The cases are written on one line, with a large brace before each. For
 * example, "x if x > 0, and −x otherwise" is `⠠⠸⠣⠭⠀⠊⠋⠀⠭⠈⠜⠼⠚⠀⠠⠸⠣⠐⠤⠭⠀⠕⠞⠓⠑⠗⠺⠊⠎⠑`.
 * In Braille ASCII, which spells each braille cell as a keyboard character,
 * that's `,_<x if x@>#j ,_<"-x otherwise`, and `,_<` is the large brace.
 *
 * If more math follows, a closing brace, `,_>`, shows where the last case ends.
 * Putting the cases on one line is Bamboo's own convention, and may change.
 */
export const piecewiseUeb = defineUebPiece("piecewise", () => ({
  parselets: [piecewiseParselet],
  writers: {
    piecewise: defineUebWriter(piecewise, (b, write) => {
      const rows: UebText[][] = b.slots.cases.map((_, item) => [
        [
          ...write({ array: "cases", item, slot: "value" }),
          ...separators[b.properties.separator]!,
          ...write(
            { array: "cases", item, slot: "condition" },
            { beforeRow: true },
          ),
        ],
      ]);
      if (b.slots.otherwise) {
        rows.push([
          [...write("otherwise"), { kind: "separator", cells: " otherwise" }],
        ]);
      }
      return [
        { kind: "rows", rows, open: ",_<", close: ",_>", closed: "none" },
      ];
    }),
  },
}));
