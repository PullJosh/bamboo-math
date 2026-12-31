import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, piecewise } from "@bamboo-math/strands";
import { defineNemethPiece, defineNemethWriter } from "../format.js";
import type { NemethPart, NemethText } from "../parts.js";
import type { NemethParselet } from "../reading.js";
import { parseRows } from "./cases.js";

const piecewiseParselet: NemethParselet = defineLeafParselet({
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
const separators: Record<string, NemethPart[]> = {
  ",": [{ kind: "comma", inList: false }],
  ";": [{ kind: "separator", cells: "_2 " }],
  space: [{ kind: "separator", cells: " " }],
  if: [{ kind: "separator", cells: " ,'if " }],
};

/**
 * Converts piecewise functions to and from Nemeth braille. A piecewise function
 * is a list of values, each with the condition it's for. It's one of the pieces
 * that make up {@link defaultNemeth}, which {@link nemeth} uses by default, so
 * you only need it if you're choosing the pieces yourself, as in
 * `nemeth([symbolsNemeth(), piecewiseNemeth()])`.
 *
 * The cases are written on one line, with a large brace before each. For
 * example, "x if x > 0, and −x otherwise" is
 * `⠨⠠⠷⠭⠀⠠⠄⠊⠋⠀⠭⠀⠨⠂⠀⠼⠴⠀⠨⠠⠷⠤⠭⠀⠠⠄⠕⠞⠓⠑⠗⠺⠊⠎⠑`. In Braille ASCII, which spells each
 * braille cell as a keyboard character, that's
 * `.,(x ,'if x .1 #0 .,(-x ,'otherwise`. The large brace is `.,(`, and `,'`
 * comes before a word.
 *
 * If more math follows, a closing brace, `.,)`, shows where the last case ends.
 * Putting the cases on one line is Bamboo's own convention, and may change.
 */
export const piecewiseNemeth = defineNemethPiece("piecewise", () => ({
  parselets: [piecewiseParselet],
  writers: {
    piecewise: defineNemethWriter(piecewise, (b, write) => {
      const rows: NemethText[][] = b.slots.cases.map((_, item) => [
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
          [...write("otherwise"), { kind: "separator", cells: " ,'otherwise" }],
        ]);
      }
      return [
        { kind: "rows", rows, open: ".,(", close: ".,)", closed: "none" },
      ];
    }),
  },
}));
