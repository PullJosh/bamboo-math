// The kinds of box on the canvas, in three roles: a source makes a value
// (from code, a math input or text), a conversion is one package function
// with its input wired in and its output wired on, and a preview shows what
// is wired into it. Everything here uses the defaults the packages ship.
import type { Strand } from "@math-libraries/strands";
import type { CodeData } from "../shared/code";
import { toDebugString, type Node } from "@math-libraries/structs";
import {
  parseStrand,
  readLatex,
  strandToLatex,
  strandToPlainText,
  type Note,
} from "../shared/conversions";

/** What flows along a wire. */
export type ValueType = "strand" | "struct" | "text";

export const valueTypeNames: Record<ValueType, string> = {
  strand: "Strand",
  struct: "Struct",
  text: "Text",
};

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
  | "debugString"
  | "strandPreview"
  | "structPreview"
  | "textPreview"
  | "latexPreview";

export type Role = "source" | "conversion" | "preview";

export type { Note };

export interface Kind {
  readonly name: KindName;
  readonly role: Role;
  readonly title: string;
  /** The package its function is from. */
  readonly package: string;
  /** The call it makes, as shown on the box. */
  readonly call?: string;
  readonly inputs: readonly ValueType[];
  /** What it gives, wired on to other boxes: none for a preview. */
  readonly output?: ValueType;
  /** What a new box of this kind holds. */
  readonly initialData: () => BoxData;
  /** Its output, given its inputs' values (none is ever undefined) and data. */
  readonly compute?: (inputs: readonly unknown[], data: BoxData) => Output;
}

/** What a source box holds: code, text or a strand. */
export interface BoxData extends Partial<CodeData> {
  readonly text?: string;
  readonly strand?: Strand;
}

export const kinds: Record<KindName, Kind> = {
  structCode: {
    name: "structCode",
    role: "source",
    title: "Struct",
    package: "structs",
    inputs: [],
    output: "struct",
    initialData: () => ({ code: 'add(multiply(2, "x"), 1)' }),
  },
  strandCode: {
    name: "strandCode",
    role: "source",
    title: "Strand",
    package: "strands",
    inputs: [],
    output: "strand",
    initialData: () => ({
      code: '[\n  bead(char, { value: "x" }),\n  bead(char, { value: "+" }),\n  bead(char, { value: "1" }),\n]',
    }),
  },
  mathInput: {
    name: "mathInput",
    role: "source",
    title: "Math input",
    package: "input",
    inputs: [],
    output: "strand",
    initialData: () => ({ strand: [] }),
    compute: (_, data) => ({ value: data.strand ?? [] }),
  },
  latexText: {
    name: "latexText",
    role: "source",
    title: "LaTeX",
    package: "text",
    inputs: [],
    output: "text",
    initialData: () => ({ text: "x^2" }),
    compute: (_, data) => ({ value: data.text ?? "" }),
  },
  plainText: {
    name: "plainText",
    role: "conversion",
    title: "Strand → plain text",
    package: "strands",
    call: "serializePlainText(strand, [\n  char, fraction, subsup, radical, matrix,\n  sum, integral, limit, piecewise, system,\n])",
    inputs: ["strand"],
    output: "text",
    initialData: () => ({}),
    compute: ([strand]) => ({ value: strandToPlainText(strand as Strand) }),
  },
  latex: {
    name: "latex",
    role: "conversion",
    title: "Strand → LaTeX",
    package: "strands",
    call: `serializeLatex(strand, [\n  char, fraction, subsup, radical, matrix,\n  sum, integral, limit, piecewise, system,\n], {\n  names: {\n    functions: functionsOf({}).map(({ name }) => name),\n    symbols: resolveGrammar([defaultGrammar()]).names.symbols,\n  },\n})`,
    inputs: ["strand"],
    output: "text",
    initialData: () => ({}),
    // With the names the input copies LaTeX with: the structs context's
    // functions and the grammar's symbols.
    compute: ([strand]) => ({ value: strandToLatex(strand as Strand) }),
  },
  readLatex: {
    name: "readLatex",
    role: "conversion",
    title: "LaTeX → strand",
    package: "parse-latex",
    call: "parse(tokenizeLatex(latex), defaultLatexParselets, undefined)",
    inputs: ["text"],
    output: "strand",
    initialData: () => ({}),
    compute: ([latex]) => readLatex(latex as string),
  },
  parseStructs: {
    name: "parseStructs",
    role: "conversion",
    title: "Strand → struct",
    package: "strands",
    call: "parseStructs(strand, resolveGrammar([defaultGrammar()]).parselets, {})",
    inputs: ["strand"],
    output: "struct",
    initialData: () => ({}),
    compute: ([strand]) => parseStrand(strand as Strand),
  },
  debugString: {
    name: "debugString",
    role: "conversion",
    title: "Struct → debug string",
    package: "structs",
    call: "toDebugString(node)",
    inputs: ["struct"],
    output: "text",
    initialData: () => ({}),
    compute: ([node]) => ({ value: toDebugString(node as Node) }),
  },
  strandPreview: preview("strandPreview", "Strand", "strand"),
  structPreview: preview("structPreview", "Struct", "struct"),
  textPreview: preview("textPreview", "Text", "text"),
  latexPreview: preview("latexPreview", "LaTeX", "text"),
};

/** A preview of what's wired into it: its output is its input. */
function preview(name: KindName, title: string, input: ValueType): Kind {
  return {
    name,
    role: "preview",
    title,
    package: "preview",
    inputs: [input],
    initialData: () => ({}),
    compute: ([value]) => ({ value }),
  };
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
    kinds: ["readLatex", "parseStructs", "latex", "plainText", "debugString"],
  },
  {
    heading: "Preview",
    kinds: ["strandPreview", "structPreview", "latexPreview", "textPreview"],
  },
];
