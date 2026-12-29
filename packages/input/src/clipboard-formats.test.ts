import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  defineBead,
  definePlugin,
  h,
  handleKeyPress,
  renderSlot,
  renderStatic,
  resolvePlugins,
  type InputConfig,
} from "./index.js";
import { defineLeafParselet } from "@bamboo-math/parse";
import {
  defineLatexPiece,
  isCommand,
  latex,
  parseArgument,
} from "@bamboo-math/latex";
import {
  definePlainTextPiece,
  isWord,
  parseOperand,
  plainText,
} from "@bamboo-math/plain-text";
import {
  bead,
  char,
  defineFormat,
  row,
  slot,
  type Bead,
  type FormatToken,
} from "@bamboo-math/strands";
import { beadsMimeType, type ClipboardContent } from "./clipboard.js";
import { chars, testSerializers } from "./fixtures/index.js";
import { at, select } from "./fixtures/scenarios.js";
import { withDefaultGrammar } from "./fixtures/plugin.js";

// The clipboard's formats, and the pieces plugins bring for them (root ADR
// 0006).

const overline = defineBead({
  name: "overline",
  layout: row(slot("body")),
  serialize: testSerializers,
  render: () => h("span", renderSlot("body")),
  read: { name: "overline", slots: { body: { name: "body" } } },
});

const overlineLatex = defineLatexPiece("overline", () => ({
  parselets: [
    defineLeafParselet({
      parse(reader) {
        if (!reader.consume(isCommand("overline"))) return undefined;
        const body = parseArgument(reader);
        return body && [bead(overline, {}, { body })];
      },
    }),
  ],
  writers: { overline: (_, write) => ["\\overline{", write("body"), "}"] },
}));

const overlinePlainText = definePlainTextPiece("overline", () => ({
  parselets: [
    defineLeafParselet({
      parse(reader) {
        if (!reader.consume(isWord("bar"))) return undefined;
        const body = parseOperand(reader);
        return body && [bead(overline, {}, { body })];
      },
    }),
  ],
  words: { bar: "alone" },
  writers: {
    overline: (_, write) => ({
      text: `bar(${write("body").text})`,
      closed: true,
    }),
  },
}));

const overlines = definePlugin("overlines", () => ({
  beads: [overline],
  formatPieces: [overlineLatex(), overlinePlainText()],
}));

const config = withDefaultGrammar(resolvePlugins([defaults(), overlines()]));
const over = (text: string) => bead(overline, {}, { body: chars(text) });
const strand = [over("x+1"), ...chars("y")];

/** What copying all of `root` puts on the clipboard. */
function copied(root: Bead[], from: InputConfig): ClipboardContent {
  const state = {
    ...createState(root),
    selection: select(at(0), at(root.length)),
  };
  const copy = { key: "c", ctrl: true, clipboard: {} };
  return handleKeyPress(state, copy, from, { platform: "other" })!.clipboard!;
}

/** The beads pasting into an empty input gives. */
function pasted(clipboard: ClipboardContent, into: InputConfig) {
  const paste = { key: "v", ctrl: true, clipboard };
  return handleKeyPress(createState([]), paste, into, { platform: "other" })
    ?.state.root;
}

describe("a plugin's format pieces", () => {
  test("write its beads, and read them back from each type", () => {
    const clipboard = copied(strand, config);
    expect(clipboard).toEqual({
      [beadsMimeType]: JSON.stringify({ beads: strand }),
      "text/plain": "bar(x+1)y",
      "application/x-latex": "\\overline{x+1}y",
    });
    for (const [type, text] of Object.entries(clipboard)) {
      expect(pasted({ [type]: text }, config), type).toEqual(strand);
    }
  });

  test("a later plugin's piece wins", () => {
    const hats = definePlugin("hats", () => ({
      formatPieces: [
        defineLatexPiece("hats", () => ({
          writers: { overline: () => "\\hat" },
        }))(),
      ],
    }));
    const later = resolvePlugins([defaults(), overlines(), hats()]);
    expect(copied([over("x")], later)).toMatchObject({
      "application/x-latex": "\\hat",
      "text/plain": "bar(x)",
    });
  });

  test("write the plain text static math is copied as", () => {
    const html = renderStatic([over("x")], {
      plugins: [defaults(), overlines()],
    });
    expect(html).toContain(">bar(x)</span></span>");
  });
});

describe("a bead no piece writes", () => {
  const bare = definePlugin("bare", () => ({ beads: [overline] }));

  test("is copied as its contents, and still pastes back from the beads", () => {
    const from = withDefaultGrammar(resolvePlugins([defaults(), bare()]));
    const clipboard = copied(strand, from);
    expect(clipboard).toMatchObject({
      "text/plain": "(x+1)y",
      "application/x-latex": "{x+1}y",
    });
    expect(pasted(clipboard, from)).toEqual(strand);
  });
});

describe("the config's clipboard", () => {
  /** Writes `<…>` around the characters, and reads only that. */
  const angle = defineFormat("angle", {
    tokenize: (text): (FormatToken & { value: string })[] => [
      { value: text, start: 0, end: text.length },
    ],
    join: (beads): string => beads.map(({ written }) => written).join(""),
    contents: (slots) => slots.join(""),
    text: (written) => `<${written}>`,
  });
  const angleCharacters = angle.definePiece("characters", () => ({
    parselets: [
      defineLeafParselet({
        parse(reader) {
          const token = reader.consume(({ value }) => /^<.*>$/.test(value));
          return token && chars(token.value.slice(1, -1));
        },
      }),
    ],
    writers: { char: angle.defineWriter(char, (b) => b.properties.value) },
  }));

  test("a format under a type of its own is written and read", () => {
    const own = {
      ...config,
      clipboard: {
        "text/plain": plainText(),
        "text/angle": angle([angleCharacters()]),
      },
    };
    expect(copied(chars("ab"), own)).toEqual({
      [beadsMimeType]: JSON.stringify({ beads: chars("ab") }),
      "text/plain": "ab",
      "text/angle": "<ab>",
    });
    // Before plain text, whichever is listed first.
    expect(pasted({ "text/plain": "q", "text/angle": "<z>" }, own)).toEqual(
      chars("z"),
    );
    expect(pasted({ "text/plain": "q", "text/angle": "z" }, own)).toEqual(
      chars("q"),
    );
  });

  test("an empty one leaves only the beads", () => {
    const own = { ...config, clipboard: {} };
    expect(Object.keys(copied(chars("a"), own))).toEqual([beadsMimeType]);
    expect(pasted({ "text/plain": "x" }, own)).toBeUndefined();
  });

  test("text that doesn't read is only pasted as characters for plain text", () => {
    const own = {
      ...config,
      clipboard: { "application/x-latex": latex() },
    };
    expect(
      pasted({ "application/x-latex": "\\frac{", "text/plain": "x" }, own),
    ).toBeUndefined();
  });

  test("the grammar's names go to every format", () => {
    expect(copied(chars("sinx"), config)["application/x-latex"]).toBe(
      "\\sin x",
    );
    const { grammar: _, ...unparsed } = config;
    expect(copied(chars("sinx"), unparsed)["application/x-latex"]).toBe("sinx");
  });
});
