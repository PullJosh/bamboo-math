// Writes src/glyphs.ts: the outlines of the characters an image can draw, from
// STIX Two Math, so an image looks the same wherever it's shown and needs no
// font there. Run it with `pnpm generate-glyphs`.
import { readFileSync, writeFileSync } from "node:fs";
import { create } from "fontkitten";

const font = create(
  readFileSync("../input/fonts/stix-two/STIXTwoMath-Regular.otf"),
);

const range = (from, to) =>
  Array.from({ length: to.codePointAt(0) - from.codePointAt(0) + 1 }, (_, i) =>
    String.fromCodePoint(from.codePointAt(0) + i),
  );

/** The italic of a letter among Unicode's math letters. */
function italicOf(letter) {
  if (letter === "h") return "ℎ";
  const [first, start] = /[a-z]/.test(letter)
    ? ["a", 0x1d44e]
    : /[A-Z]/.test(letter)
      ? ["A", 0x1d434]
      : ["α", 0x1d6fc];
  return String.fromCodePoint(
    start + letter.codePointAt(0) - first.codePointAt(0),
  );
}

const letters = [...range("a", "z"), ...range("A", "Z"), ...range("α", "ω")];
const upright = [...range("0", "9"), ..."−+=.,()[]/|:%°′″$'&?!<>≤≥"];

const commands = {
  moveTo: "M",
  lineTo: "L",
  quadraticCurveTo: "Q",
  bezierCurveTo: "C",
  closePath: "Z",
};

/** A glyph's width and outline, in thousandths of its size, y going down. */
function glyph(character) {
  const [found] = font.glyphsForString(character);
  if (!found || found.id === 0) throw new Error(`No glyph for ${character}`);
  const scale = 1000 / font.unitsPerEm;
  const path = found.path.commands
    .map(
      ({ command, args }) =>
        commands[command] +
        args
          .map((arg, i) => Math.round(i % 2 ? -arg * scale : arg * scale))
          .join(" "),
    )
    .join("");
  return [Math.round(found.advanceWidth * scale), path];
}

const lines = [
  ...upright.map((character) => [character, glyph(character)]),
  ...letters.map((letter) => [letter, glyph(italicOf(letter))]),
].map(
  ([character, [width, path]]) =>
    `  ${JSON.stringify(character)}: [${width}, ${JSON.stringify(path)}],`,
);

writeFileSync(
  "src/glyphs.ts",
  `// Written by scripts/generate-glyphs.js. Don't edit it by hand.
//
// These outlines are drawn from STIX Two Math's, and changed from them: scaled
// to 1000 units and rounded. They're under the font's license, the SIL Open
// Font License 1.1, in licenses/STIX-Two-OFL.txt.

/**
 * Each character an image can draw, with its width and outline in thousandths
 * of its size, y going down from the baseline. Letters are math italics.
 */
export const glyphs: Readonly<
  Record<string, readonly [width: number, path: string]>
> = {
${lines.join("\n")}
};
`,
);
