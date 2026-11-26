// What a code box's code can use: every export of a package, already in
// scope, and the type its value should have. The code is a TypeScript
// expression; the worker type-checks it and compiles it to JavaScript, and
// it runs here with the package's exports as its free names.
import * as strands from "@math-libraries/strands";
import * as structs from "@math-libraries/structs";
import { typescript, type CodeScope } from "./typescript/client";

export interface CodeLanguage {
  readonly scope: CodeScope;
  readonly values: Readonly<Record<string, unknown>>;
}

const isIdentifier = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name);

function languageOf(
  module: string,
  exports: Record<string, unknown>,
  /** Type imports and declarations, and the type the value should have. */
  types: { imports: string[]; declarations?: string; valueType: string },
  /** Values declared in `types.declarations`, not imported. */
  extras: Record<string, unknown> = {},
): CodeLanguage {
  const names = Object.keys(exports).filter(isIdentifier);
  const prefix = [
    `import { ${names.join(", ")} } from "${module}";`,
    `import type { ${types.imports.join(", ")} } from "${module}";`,
    types.declarations ?? "",
    `export const value: ${types.valueType} = (`,
    "",
  ].join("\n");
  return {
    scope: { prefix, suffix: "\n);\n" },
    values: { ...exports, ...extras },
  };
}

export const structsLanguage = languageOf(
  "@math-libraries/structs",
  { ...structs },
  { imports: ["Node"], valueType: "Node" },
);

/**
 * A char bead for each character of `text`. Not a package export: the
 * graphing calculator writes the same helper, so strands may want one.
 */
const chars = (text: string): strands.Strand =>
  [...text].map((value) => strands.bead(strands.char, { value }));

export const strandsLanguage = languageOf(
  "@math-libraries/strands",
  { ...strands },
  {
    imports: ["Bead", "Strand"],
    declarations:
      "/** A char bead for each character of `text` (a canvas helper, not a strands export). */\ndeclare function chars(text: string): Strand;",
    valueType: "Strand",
  },
  { chars },
);

/** What running a code box gives. */
export type CodeResult =
  | { readonly value: unknown }
  | { readonly error: string }
  | { readonly empty: true };

/** Runs a code box's code in its language's scope. */
export async function runCode(
  language: CodeLanguage,
  code: string,
): Promise<CodeResult> {
  if (code.trim() === "") return { empty: true };
  try {
    const javascript = await typescript.transpile(code);
    const names = Object.keys(language.values).filter(isIdentifier);
    const run = new Function(...names, `return ${javascript}`) as (
      ...values: unknown[]
    ) => unknown;
    return { value: run(...names.map((name) => language.values[name])) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}
