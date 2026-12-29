import { describe, expect, test } from "vitest";
import {
  defineJuxtapositionParselet,
  defineLeafParselet,
  type Reader,
} from "@bamboo-math/parse";
import {
  bead,
  char,
  chars,
  defineBeadType,
  defineFormat,
  fraction,
  matrix,
  row,
  slot,
  unread,
  type Bead,
  type FormatContext,
  type FormatJoinContext,
  type FormatToken,
  type Strand,
} from "@bamboo-math/strands";

// Outside-in tests of flat formats (root ADRs 0004 and 0006): a small format
// of an author's own, written importing only from the packages' entries. It
// writes `<1|2>` for a fraction, `[1,2;3,4]` for a matrix and `\sin` for a
// function name, and ignores spaces.

interface Token extends FormatToken {
  /** A character on its own, or with a `\` before it, or a `\name`. */
  readonly kind: "char" | "escaped" | "name";
  readonly value: string;
}

interface Written {
  readonly text: string;
  /** Whether it ends in a `\name`, which a letter after it would join. */
  readonly endsInName: boolean;
}

interface SlotOptions {
  /** Whether the slot is a matrix entry, where `,` and `;` are escaped. */
  readonly entry: boolean;
}

const done = (text: string): Written => ({ text, endsInName: false });

const valueOf = (item: Bead | undefined): string | undefined =>
  item?.type === "char" ? (item.properties.value as string) : undefined;

const tiny = defineFormat("tiny", {
  tokenize(text): Token[] {
    return [...text.matchAll(/\\([a-z]+)|\\(.)|(\S)/g)].map((match) => {
      const [whole, name, escaped, plain] = match;
      return {
        kind: name ? "name" : escaped ? "escaped" : "char",
        value: (name ?? escaped ?? plain)!,
        start: match.index,
        end: match.index + whole.length,
      };
    });
  },
  join(
    beads,
    { names, slot: options }: FormatJoinContext<SlotOptions>,
  ): Written {
    let joined = done("");
    const add = (next: Written) => {
      const space = joined.endsInName && /^[a-z]/.test(next.text) ? " " : "";
      joined = { ...next, text: joined.text + space + next.text };
    };
    for (let i = 0; i < beads.length;) {
      const name = names.functions.find((letters) =>
        [...letters].every(
          (letter, j) => valueOf(beads[i + j]?.bead) === letter,
        ),
      );
      if (name !== undefined) {
        add({ text: `\\${name}`, endsInName: true });
        i += name.length;
        continue;
      }
      const { bead: item, written } = beads[i]!;
      const value = valueOf(item);
      const isSeparator = value === "," || value === ";";
      add(options?.entry && isSeparator ? done(`\\${value}`) : written);
      i++;
    }
    return joined;
  },
  contents: (slots) => done(`(${slots.map(({ text }) => text).join(" ")})`),
  unread: done,
  text: ({ text }) => text,
});

type TinyReader = Reader<Token, Strand, FormatContext>;

const isMark = (mark: string) => (token: Token) =>
  token.kind === "char" && token.value === mark;

const characters = tiny.definePiece("characters", () => ({
  parselets: [
    defineLeafParselet({
      parse(reader: TinyReader) {
        const token = reader.consume(
          ({ kind, value }) => kind !== "char" || !"<|>[,;]".includes(value),
        );
        return token && chars(token.value);
      },
    }),
    defineJuxtapositionParselet({
      bindingPower: 0,
      combine: (left: Strand, right: Strand) => [...left, ...right],
    }),
  ],
  writers: { char: tiny.defineWriter(char, (b) => done(b.properties.value)) },
}));

const fractions = tiny.definePiece(
  "fractions",
  ({ bar = "|" }: { bar?: string } = {}) => ({
    parselets: [
      defineLeafParselet({
        parse(reader: TinyReader) {
          if (!reader.consume(isMark("<"))) return undefined;
          const numerator = reader.parseRight();
          if (!numerator || !reader.consume(isMark("|"))) return undefined;
          const denominator = reader.parseRight();
          if (!denominator || !reader.consume(isMark(">"))) return undefined;
          return [bead(fraction, {}, { numerator, denominator })];
        },
      }),
    ],
    writers: {
      fraction: tiny.defineWriter(fraction, (_, write) =>
        done(
          `<${write("numerator").text}${bar}${write({ slot: "denominator" }).text}>`,
        ),
      ),
    },
  }),
);

const matrices = tiny.definePiece("matrices", () => ({
  parselets: [
    defineLeafParselet({
      parse(reader: TinyReader) {
        if (!reader.consume(isMark("["))) return undefined;
        const cells: { entry: Strand }[][] = [[]];
        for (;;) {
          const entry = reader.parseRight();
          if (!entry) return undefined;
          cells.at(-1)!.push({ entry });
          if (reader.consume(isMark("]"))) return [bead(matrix, {}, { cells })];
          if (reader.consume(isMark(";"))) cells.push([]);
          else if (!reader.consume(isMark(","))) return undefined;
        }
      },
    }),
  ],
  writers: {
    matrix: tiny.defineWriter(matrix, (b, write) => {
      const rows = b.slots.cells.map((cells, r) =>
        cells.map(
          (_, c) =>
            write(
              { array: "cells", row: r, col: c, slot: "entry" },
              { entry: true },
            ).text,
        ),
      );
      return done(`[${rows.map((cells) => cells.join(",")).join(";")}]`);
    }),
  },
}));

const defaultTiny = tiny.definePreset("defaultTiny", [
  characters,
  fractions,
  matrices,
]);

const format = tiny([defaultTiny()]);
const names = { functions: ["sin"] };

const fractionOf = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

/** A bead type the format has no writer for. */
const binomial = defineBeadType({
  name: "binomial",
  layout: row(slot("n"), slot("k")),
});

describe("reading and writing", () => {
  test.each<[string, string, Strand]>([
    ["characters", "x+1", chars("x+1")],
    [
      "nothing around a bead's slots",
      "2<x+1|3>",
      [...chars("2"), fractionOf("x+1", "3")],
    ],
    ["a name, kept apart from a letter after it", "\\sin x", chars("sinx")],
    ["a name with no letter after it", "\\sin2", chars("sin2")],
    [
      "a name before a bead",
      "\\sin<1|2>",
      [...chars("sin"), fractionOf("1", "2")],
    ],
    [
      "a slot array, with what its writer passed for each slot",
      "[1,b\\,c;<1|2>,4]",
      [
        bead(
          matrix,
          {},
          {
            cells: [
              [{ entry: chars("1") }, { entry: chars("b,c") }],
              [{ entry: [fractionOf("1", "2")] }, { entry: chars("4") }],
            ],
          },
        ),
      ],
    ],
  ])("writes %s", (_, text, strand) => {
    expect(format.write(strand, { names })).toEqual({
      result: text,
      issues: [],
    });
    expect(format.read(text, { names }).result).toEqual(strand);
  });

  test("a slot's options reach only the slot they were passed for", () => {
    const strand = [
      ...chars(","),
      bead(matrix, {}, { cells: [[{ entry: chars(",") }]] }),
    ];
    expect(format.write(strand).result).toBe(",[\\,]");
  });

  test("without names, letters stand on their own", () => {
    expect(format.write(chars("sinx")).result).toBe("sinx");
  });

  test("an empty strand is written as `join` writes one", () => {
    expect(format.write([])).toEqual({ result: "", issues: [] });
  });
});

describe("ranges count characters of the text", () => {
  test("in the source map, at any depth", () => {
    //            0123456789
    const text = " \\sin <1|2>";
    const { sourceMap } = format.read(text);
    const slices: string[] = [];
    const visit = (entries: typeof sourceMap): void => {
      for (const { range, parts } of entries) {
        expect(range.path).toEqual([]);
        slices.push(text.slice(range.start, range.end));
        visit(parts);
      }
    };
    visit(sourceMap);
    expect(slices).toEqual(["\\sin <1|2>", "\\sin", "<1|2>", "1", "2"]);
  });

  test("in issues and fragments", () => {
    const { result, issues, fragments } = format.read("\\sin  > x");
    expect(result).toBeUndefined();
    expect(issues).toEqual([
      { kind: "unexpected", range: { path: [], start: 6, end: 7 } },
    ]);
    expect(fragments).toEqual([
      { result: chars("sin"), range: { path: [], start: 0, end: 4 } },
      { result: chars("x"), range: { path: [], start: 8, end: 9 } },
    ]);
  });

  test("in an empty text", () => {
    expect(format.read("").issues).toEqual([
      { kind: "empty", range: { path: [], start: 0, end: 0 } },
    ]);
  });

  test("in a text too long to recurse through", () => {
    const text = "x".repeat(5000);
    expect(format.read(text).result).toHaveLength(5000);
  });
});

describe("reading with `recover`", () => {
  const bad = (text: string) => bead(unread, { format: "tiny", text });

  test("puts what no parselet reads in unread beads, in place", () => {
    const text = "1 > , 2 <3|4";
    const { result, issues } = format.read(text, { recover: true });
    expect(result).toEqual([
      ...chars("1"),
      bad("> ,"),
      ...chars("2"),
      // All that a parselet took before it declined.
      bad("<3|"),
      ...chars("4"),
    ]);
    expect(issues).toEqual(format.read(text).issues);
  });

  test("the source map covers what was recovered", () => {
    const text = "1 > 2 <3";
    const { result, sourceMap } = format.read(text, { recover: true });
    expect(
      sourceMap.map((entry) => [
        text.slice(entry.range.start, entry.range.end),
        entry.result.map((found) => result.indexOf(found)),
      ]),
    ).toEqual([
      ["1", [0]],
      [">", [1]],
      ["2", [2]],
      ["<", [3]],
      ["3", [4]],
    ]);
  });

  test("a parselet can give beads where it would have declined", () => {
    const holes = tiny.definePiece("holes", () => ({
      parselets: [
        defineLeafParselet({
          parse(reader) {
            const open = reader.consume(isMark("<"));
            if (!open) return undefined;
            const numerator = reader.parseRight();
            if (!numerator || !reader.context.recovering) return undefined;
            const rest = reader.consume(isMark("|"));
            return [
              bead(fraction, {}, { numerator }),
              ...(rest ? reader.context.recovering.unread(rest) : []),
            ];
          },
        }),
      ],
    }));
    const recovering = tiny([defaultTiny(), holes()]);
    expect(recovering.read("<1").result).toBeUndefined();
    expect(recovering.read("<1|", { recover: true }).result).toEqual([
      fractionOf("1", ""),
      bad("|"),
    ]);
    // Text that reads isn't read again.
    expect(recovering.read("<1|2>", { recover: true }).result).toEqual([
      fractionOf("1", "2"),
    ]);
  });

  test("an unread bead is written only by its own format", () => {
    const other = bead(unread, { format: "latex", text: "\\foo" });
    expect(format.write([bad("<"), other, ...chars("x")])).toEqual({
      result: "<x",
      issues: [{ kind: "unwritten", beadType: "unread", path: [], index: 1 }],
    });
  });
});

describe("a bead with no writer", () => {
  const binomialOf = (n: Strand, k: string) =>
    bead(binomial, {}, { n, k: chars(k) });

  test("is written as its contents, with an issue where it is", () => {
    const strand = [
      ...chars("2"),
      bead(
        fraction,
        {},
        {
          numerator: [
            ...chars("x"),
            binomialOf([binomialOf(chars("a"), "b")], "k"),
          ],
          denominator: chars("3"),
        },
      ),
    ];
    const numerator = { bead: 1, slot: "numerator" };
    expect(format.write(strand)).toEqual({
      result: "2<x((a b) k)|3>",
      issues: [
        {
          kind: "unwritten",
          beadType: "binomial",
          path: [numerator],
          index: 1,
        },
        {
          kind: "unwritten",
          beadType: "binomial",
          path: [numerator, { bead: 1, slot: "n" }],
          index: 0,
        },
      ],
    });
  });

  test("includes slot arrays, and leaves out absent slots", () => {
    const unknown: Bead = {
      type: "unknown",
      properties: {},
      slots: {
        absent: null,
        grid: [
          [{ entry: chars("1") }, { entry: chars("2") }],
          [{ entry: chars("3") }, { entry: chars("4") }],
        ],
        list: [
          { a: chars("5"), b: null },
          { a: chars("6"), b: chars("7") },
        ],
        empty: [],
        body: chars("8"),
      },
    };
    expect(format.write([unknown]).result).toBe("(1 2 3 4 5  6 7  8)");
  });
});

describe("combining pieces", () => {
  const roundFractions = tiny.definePiece("roundFractions", () => ({
    writers: {
      fraction: tiny.defineWriter(fraction, (_, write) =>
        done(`(${write("numerator").text}/${write("denominator").text})`),
      ),
    },
  }));
  const half = [fractionOf("1", "2")];

  test("a later piece's writer replaces a built-in one", () => {
    const replaced = tiny([defaultTiny(), roundFractions()]);
    expect(replaced.write(half).result).toBe("(1/2)");
    expect(replaced.read("<1|2>").result).toEqual(half);
  });

  test("a preset passes options to its pieces, and leaves pieces out", () => {
    expect(
      tiny([defaultTiny({ fractions: { bar: "/" } })]).write(half).result,
    ).toBe("<1/2>");
    const without = tiny([defaultTiny({ fractions: false })]);
    expect(without.beadTypes).toEqual(["char", "matrix"]);
    expect(without.read("<1|2>").result).toBeUndefined();
  });

  test("two pieces with one name throw", () => {
    expect(() => tiny([defaultTiny(), fractions()])).toThrow(
      'Two format pieces are named "fractions"',
    );
  });

  test("`with` adds pieces, which win, and leaves the format as it was", () => {
    expect(format.with([roundFractions()]).write(half).result).toBe("(1/2)");
    expect(format.write(half).result).toBe("<1|2>");
  });

  test("`with` replaces an earlier piece of the same name", () => {
    const replaced = format.with([fractions({ bar: "/" })]);
    expect(replaced.write(half).result).toBe("<1/2>");
  });

  test("a format's tokenizer gets its pieces' words", () => {
    const words = defineFormat("words", {
      tokenize: (text, context): FormatToken[] => {
        found.push([...context.words]);
        return [];
      },
      join: (): string => "",
      contents: () => "",
      unread: (text) => text,
      text: (written) => written,
    });
    const found: [string, string][][] = [];
    const greek = words.definePiece("greek", () => ({
      words: { pi: "alone", sin: "alone" },
    }));
    const functions = words.definePiece("functions", () => ({
      words: { sin: "anywhere" },
    }));
    words([greek()]).with([functions()]).read("");
    expect(found).toEqual([
      [
        ["pi", "alone"],
        ["sin", "anywhere"],
      ],
    ]);
  });

  test("a piece of another format is ignored by `with`, and throws otherwise", () => {
    const other = defineFormat("other", {
      tokenize: (): FormatToken[] => [],
      join: (): string => "",
      contents: () => "",
      unread: (text) => text,
      text: (written) => written,
    });
    const piece = other.definePiece("fractions", () => ({
      writers: { fraction: () => "other" },
    }));
    expect(format.with([piece()]).write(half).result).toBe("<1|2>");
    // @ts-expect-error -- a piece of another format
    expect(() => tiny([piece()])).toThrow(
      'The format piece "fractions" is for the format "other", not "tiny".',
    );
  });

  test("a writer's slots are checked against its bead type", () => {
    const misspelled = tiny.definePiece("misspelled", () => ({
      writers: {
        // @ts-expect-error -- a fraction has no slot named "top"
        fraction: tiny.defineWriter(fraction, (_, write) => write("top")),
      },
    }));
    expect(() => format.with([misspelled()]).write(half)).toThrow(
      'A "fraction" bead has no slot',
    );
  });
});

describe("spelling", () => {
  test("a format has one spelling unless it says otherwise", () => {
    expect(format.respell("<1|2>")).toBe("<1|2>");
    expect(format.otherSpelling).toBeUndefined();
  });
});
