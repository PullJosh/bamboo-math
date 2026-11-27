// The packages' conversions between LaTeX, strands and structs, as the
// example apps call them: each with its options, and the code that call is.
// With no options, each is what the packages ship.
import { parse } from "@math-libraries/parse";
import {
  defaultLatexParselets,
  defineLatexParselets,
  tokenizeLatex,
} from "@math-libraries/parse-latex";
import {
  char,
  defaultGrammar,
  fraction,
  integral,
  limit,
  matrix,
  parseStructs,
  piecewise,
  radical,
  resolveGrammar,
  serializeLatex,
  serializePlainText,
  subsup,
  sum,
  system,
  type BeadType,
  type Strand,
} from "@math-libraries/strands";
import {
  defaultFunctions,
  functionsOf,
  type Context,
  type LetterConstant,
  type Node,
} from "@math-libraries/structs";

/**
 * The strands package's built-in bead types. Strands has no list of them, so
 * this one is written out here; the input's `defaults()` plugin has its own.
 */
export const beadTypes: readonly BeadType[] = [
  char,
  fraction,
  subsup,
  radical,
  matrix,
  sum,
  integral,
  limit,
  piecewise,
  system,
];

/** A note about how a conversion went, such as a parse issue. */
export interface Note {
  readonly label: string;
  readonly detail?: string;
  /** A struct the note is about, such as a fragment that parsed. */
  readonly struct?: Node;
}

/** What a parse gives: its result, or why there's none, and its issues. */
export interface Parsed<T> {
  readonly value?: T;
  readonly error?: string;
  /** Why there's no value though nothing went wrong. */
  readonly waiting?: string;
  readonly notes: readonly Note[];
}

// LaTeX → strand

export interface LatexSettings {
  /** Tokens written as char beads, beyond the default symbols. */
  readonly symbols: readonly { token: string; chars: string }[];
}

export const defaultLatexSettings: LatexSettings = { symbols: [] };

const symbolsOf = (settings: LatexSettings) =>
  Object.fromEntries(
    settings.symbols
      .filter(({ token }) => token.trim() !== "")
      .map(({ token, chars }) => [token.trim(), chars]),
  );

export function readLatex(
  latex: string,
  settings: LatexSettings = defaultLatexSettings,
): Parsed<Strand> {
  const symbols = symbolsOf(settings);
  const parselets =
    Object.keys(symbols).length > 0
      ? defineLatexParselets({ symbols })
      : defaultLatexParselets;
  const { result, issues, fragments } = parse(
    tokenizeLatex(latex),
    parselets,
    undefined,
  );
  const notes: Note[] = issues.map((issue) => ({
    label: issue.kind,
    // The source is the tokens, so the range counts tokens.
    detail: `tokens ${issue.range.start}–${issue.range.end}`,
  }));
  if (!result && fragments.length > 0) {
    notes.push({
      label: `${fragments.length} fragment${fragments.length === 1 ? "" : "s"} read`,
    });
  }
  if (result) return { value: [...result], notes };
  if (latex.trim() === "") return { waiting: "The LaTeX is empty.", notes };
  return { error: "The LaTeX doesn't read whole.", notes };
}

export function latexCallCode(settings: LatexSettings): string {
  const symbols = symbolsOf(settings);
  const options =
    Object.keys(symbols).length > 0
      ? `{ symbols: ${JSON.stringify(symbols)} }`
      : "";
  if (!options) {
    return "parse(tokenizeLatex(latex), defaultLatexParselets, undefined);";
  }
  return [
    `const parselets = defineLatexParselets(${options});`,
    "parse(tokenizeLatex(latex), parselets, undefined);",
  ].join("\n");
}

// Strand → struct

export const grammarPieces = [
  "numbers",
  "names",
  "operators",
  "brackets",
  "fractions",
  "scripts",
  "radicals",
  "matrices",
  "systems",
] as const;

export type GrammarPieceName = (typeof grammarPieces)[number];

export interface StructsSettings {
  /** The grammar pieces of `defaultGrammar` that are on. */
  readonly pieces: Readonly<Record<GrammarPieceName, boolean>>;
  /** Names longer than one letter that are one symbol: the names piece's. */
  readonly symbols: readonly string[];
  /** What `(a, b)` is: the brackets piece's. */
  readonly roundPair: "tuple" | "interval";
  /** The context's letter constants. */
  readonly constants: Readonly<Record<LetterConstant, boolean>>;
  /** Whether the known functions (`sin`, `log`, …) are functions. */
  readonly knownFunctions: boolean;
  /** More functions, called only with parentheses, as `f(x)`. */
  readonly functions: readonly string[];
  /** Names whose subscripts are indices. */
  readonly indexed: readonly string[];
}

export const defaultStructsSettings: StructsSettings = {
  pieces: Object.fromEntries(
    grammarPieces.map((name) => [name, true]),
  ) as Record<GrammarPieceName, boolean>,
  symbols: [],
  roundPair: "tuple",
  constants: { e: true, i: true },
  knownFunctions: true,
  functions: [],
  indexed: [],
};

/** The options for `defaultGrammar`: only those that aren't the default. */
function grammarOptionsOf(settings: StructsSettings) {
  const options: Record<string, unknown> = {};
  for (const name of grammarPieces) {
    if (!settings.pieces[name]) options[name] = false;
  }
  if (settings.pieces.names && settings.symbols.length > 0) {
    options.names = { symbols: settings.symbols };
  }
  if (settings.pieces.brackets && settings.roundPair !== "tuple") {
    options.brackets = { roundPair: settings.roundPair };
  }
  return options;
}

/** The structs context: only what isn't the default. */
function contextOf(settings: StructsSettings): Context {
  const context: {
    -readonly [K in keyof Context]: Context[K];
  } = {};
  const constants = (["e", "i"] as const).filter(
    (letter) => settings.constants[letter],
  );
  if (constants.length < 2) context.constants = constants;
  if (!settings.knownFunctions || settings.functions.length > 0) {
    context.functions = [
      ...(settings.knownFunctions ? defaultFunctions : []),
      ...settings.functions.map((name) => ({
        name,
        parenthesesRequired: true,
      })),
    ];
  }
  if (settings.indexed.length > 0) context.indexed = settings.indexed;
  return context;
}

export function grammarOf(settings: StructsSettings = defaultStructsSettings) {
  return resolveGrammar([
    defaultGrammar(
      grammarOptionsOf(settings) as Parameters<typeof defaultGrammar>[0],
    ),
  ]);
}

export function parseStrand(
  strand: Strand,
  settings: StructsSettings = defaultStructsSettings,
): Parsed<Node> {
  const parsed = parseStructs(
    strand,
    grammarOf(settings).parselets,
    contextOf(settings),
  );
  const notes: Note[] = [
    ...parsed.issues.map((issue) => ({
      label: issue.kind,
      detail: issue.beadType && `a ${issue.beadType} bead`,
    })),
    ...(parsed.result
      ? []
      : parsed.fragments.map((fragment) => ({
          label: "fragment",
          struct: fragment.result,
        }))),
  ];
  if (parsed.result) return { value: parsed.result, notes };
  if (strand.length === 0) return { waiting: "The strand is empty.", notes };
  return { error: "The strand doesn't parse.", notes };
}

export function structsCallCode(settings: StructsSettings): string {
  const options = grammarOptionsOf(settings);
  const context = contextOf(settings);
  const grammar =
    Object.keys(options).length > 0
      ? `defaultGrammar(${literal(options)})`
      : "defaultGrammar()";
  let contextCode = literal(context);
  if (context.functions) {
    // Written with `defaultFunctions` rather than every known function.
    const extra = context.functions.filter((f) => f.parenthesesRequired);
    contextCode = literal({ ...context, functions: "__FUNCTIONS__" }).replace(
      '"__FUNCTIONS__"',
      `[${[
        ...(settings.knownFunctions ? ["...defaultFunctions"] : []),
        ...extra.map((f) => literal(f)),
      ].join(", ")}]`,
    );
  }
  return [
    `const { parselets } = resolveGrammar([${grammar}]);`,
    `parseStructs(strand, parselets, ${contextCode});`,
  ].join("\n");
}

/** A value as a short JavaScript literal: `{ names: { symbols: ["cost"] } }`. */
function literal(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(literal).join(", ")}]`;
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value);
    if (entries.length === 0) return "{}";
    return `{ ${entries.map(([key, v]) => `${key}: ${literal(v)}`).join(", ")} }`;
  }
  return JSON.stringify(value);
}

// Strand → text

export function strandToPlainText(strand: Strand): string {
  return serializePlainText(strand, beadTypes);
}

/** With the names the input copies LaTeX with. */
export function strandToLatex(
  strand: Strand,
  settings: StructsSettings = defaultStructsSettings,
): string {
  return serializeLatex(strand, beadTypes, {
    names: {
      functions: functionsOf(contextOf(settings)).map(({ name }) => name),
      symbols: grammarOf(settings).names.symbols,
    },
  });
}
