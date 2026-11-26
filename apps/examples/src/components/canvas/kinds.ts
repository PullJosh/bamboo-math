// The kinds of box on the canvas. A source box makes a value (from code, a
// math input or text); every other box is one package function, with its
// inputs wired in. Everything here uses the defaults the packages ship.
import { parse } from "@math-libraries/parse";
import {
  defaultLatexParselets,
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
  functionsOf,
  toDebugString,
  type Context,
  type Node,
} from "@math-libraries/structs";

/** What flows along a wire. */
export type ValueType = "strand" | "struct" | "text";

export const valueTypeNames: Record<ValueType, string> = {
  strand: "Strand",
  struct: "Struct",
  text: "Text",
};

/** A note about how a box's function went, such as a parse issue. */
export interface Note {
  readonly label: string;
  readonly detail?: string;
  /** A struct the note is about, such as a fragment that parsed. */
  readonly struct?: Node;
}

/** What a box gives: its value, or why it has none. */
export interface Output {
  readonly value?: unknown;
  readonly error?: string;
  /** Why there's no value though nothing went wrong, such as no input yet. */
  readonly waiting?: string;
  readonly notes?: readonly Note[];
}

export type KindName =
  | "structCode"
  | "strandCode"
  | "mathInput"
  | "latexText"
  | "plainText"
  | "latex"
  | "readLatex"
  | "parseStructs"
  | "debugString";

export interface Kind {
  readonly name: KindName;
  readonly title: string;
  /** The package its function is from. */
  readonly package: string;
  /** The call it makes, as shown on the box. */
  readonly call?: string;
  readonly inputs: readonly ValueType[];
  readonly output: ValueType;
  /** What a new box of this kind holds. */
  readonly initialData: () => BoxData;
  /** Its output, given its inputs' values (none is ever undefined) and data. */
  readonly compute?: (inputs: readonly unknown[], data: BoxData) => Output;
}

/** What a source box holds: code, text or a strand. */
export interface BoxData {
  readonly code?: string;
  readonly text?: string;
  readonly strand?: Strand;
}

/**
 * The strands package's built-in bead types. Strands has no list of them, so
 * this one is written out here; the input's `defaults()` plugin has its own.
 */
const beadTypes: readonly BeadType[] = [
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

const grammar = resolveGrammar([defaultGrammar()]);
const structsContext: Context = {};

export const kinds: Record<KindName, Kind> = {
  structCode: {
    name: "structCode",
    title: "Struct",
    package: "structs",
    inputs: [],
    output: "struct",
    initialData: () => ({ code: 'add(multiply(2, "x"), 1)' }),
  },
  strandCode: {
    name: "strandCode",
    title: "Strand",
    package: "strands",
    inputs: [],
    output: "strand",
    initialData: () => ({ code: 'chars("x+1")' }),
  },
  mathInput: {
    name: "mathInput",
    title: "Math input",
    package: "input",
    inputs: [],
    output: "strand",
    initialData: () => ({ strand: [] }),
    compute: (_, data) => ({ value: data.strand ?? [] }),
  },
  latexText: {
    name: "latexText",
    title: "LaTeX",
    package: "text",
    inputs: [],
    output: "text",
    initialData: () => ({ text: "\\frac{x+1}{2}" }),
    compute: (_, data) => ({ value: data.text ?? "" }),
  },
  plainText: {
    name: "plainText",
    title: "Strand → plain text",
    package: "strands",
    call: "serializePlainText(strand, beadTypes)",
    inputs: ["strand"],
    output: "text",
    initialData: () => ({}),
    compute: ([strand]) => ({
      value: serializePlainText(strand as Strand, beadTypes),
    }),
  },
  latex: {
    name: "latex",
    title: "Strand → LaTeX",
    package: "strands",
    call: "serializeLatex(strand, beadTypes, { names })",
    inputs: ["strand"],
    output: "text",
    initialData: () => ({}),
    // With the names the input copies LaTeX with: the structs context's
    // functions and the grammar's symbols.
    compute: ([strand]) => ({
      value: serializeLatex(strand as Strand, beadTypes, {
        names: {
          functions: functionsOf(structsContext).map(({ name }) => name),
          symbols: grammar.names.symbols,
        },
      }),
    }),
  },
  readLatex: {
    name: "readLatex",
    title: "LaTeX → strand",
    package: "parse-latex",
    call: "parse(tokenizeLatex(latex), defaultLatexParselets)",
    inputs: ["text"],
    output: "strand",
    initialData: () => ({}),
    compute: ([latex]) => {
      const { result, issues, fragments } = parse(
        tokenizeLatex(latex as string),
        defaultLatexParselets,
        undefined,
      );
      const notes = [
        ...issues.map((issue) => ({
          label: issue.kind,
          detail: `characters ${issue.range.start}–${issue.range.end}`,
        })),
        ...(result ? [] : fragmentNotes(fragments.length)),
      ];
      return result
        ? { value: [...result], notes }
        : { error: "The LaTeX doesn't read whole.", notes };
    },
  },
  parseStructs: {
    name: "parseStructs",
    title: "Strand → struct",
    package: "strands",
    call: "parseStructs(strand, defaultGrammar, {})",
    inputs: ["strand"],
    output: "struct",
    initialData: () => ({}),
    compute: ([strand]) => {
      const parsed = parseStructs(
        strand as Strand,
        grammar.parselets,
        structsContext,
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
      return parsed.result
        ? { value: parsed.result, notes }
        : (strand as Strand).length === 0
          ? { waiting: "The strand is empty.", notes }
          : { error: "The strand doesn't parse.", notes };
    },
  },
  debugString: {
    name: "debugString",
    title: "Struct → debug string",
    package: "structs",
    call: "toDebugString(node)",
    inputs: ["struct"],
    output: "text",
    initialData: () => ({}),
    compute: ([node]) => ({ value: toDebugString(node as Node) }),
  },
};

function fragmentNotes(count: number): Note[] {
  return count === 0
    ? []
    : [{ label: `${count} fragment${count === 1 ? "" : "s"} read` }];
}

/** The kinds in the order the palette lists them, under headings. */
export const palette: readonly {
  heading: string;
  kinds: readonly KindName[];
}[] = [
  {
    heading: "Make",
    kinds: ["structCode", "strandCode", "mathInput", "latexText"],
  },
  {
    heading: "Convert",
    kinds: ["parseStructs", "debugString", "plainText", "latex", "readLatex"],
  },
];
