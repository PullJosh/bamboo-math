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
  /** Type imports, and the type the value should have. */
  types: { imports: string[]; valueType: string },
): CodeLanguage {
  const names = Object.keys(exports).filter(isIdentifier);
  const prefix = [
    `import { ${names.join(", ")} } from "${module}";`,
    `import type { ${types.imports.join(", ")} } from "${module}";`,
    `export const value: ${types.valueType} = (`,
    "",
  ].join("\n");
  return {
    scope: { prefix, suffix: "\n);\n" },
    values: exports,
  };
}

export const structsLanguage = languageOf(
  "@math-libraries/structs",
  { ...structs },
  { imports: ["Node"], valueType: "Node" },
);

export const strandsLanguage = languageOf(
  "@math-libraries/strands",
  { ...strands },
  { imports: ["Bead", "Strand"], valueType: "Strand" },
);

/**
 * JSON typed as the value it should be, with no helpers in scope: JSON is a
 * TypeScript expression, so the worker checks it against `Node` or `Strand`
 * and completes its keys and `kind`s.
 */
function jsonLanguageOf(module: string, valueType: string): CodeLanguage {
  return {
    scope: {
      prefix: `import type { ${valueType} } from "${module}";\nexport const value: ${valueType} = (\n`,
      suffix: "\n);\n",
    },
    values: {},
  };
}

export const structsJsonLanguage = jsonLanguageOf(
  "@math-libraries/structs",
  "Node",
);
export const strandsJsonLanguage = jsonLanguageOf(
  "@math-libraries/strands",
  "Strand",
);

/** What running a code box gives. */
export type CodeResult =
  | { readonly value: unknown }
  | { readonly error: string }
  | { readonly empty: true };

/** Why a value isn't a strand or a struct, or nothing if it is one. */
export const valueProblem = {
  strand: (value: unknown) =>
    Array.isArray(value)
      ? undefined
      : "Not a strand: a strand is an array of beads.",
  struct: (value: unknown) =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { kind?: unknown }).kind === "string"
      ? undefined
      : "Not a struct: a struct is an object with a kind.",
};

/**
 * What a strand or struct editor holds: its TypeScript, the JSON of the
 * value it last built, and which of the two is shown.
 */
export interface CodeData {
  readonly code: string;
  /** The value's JSON, as typed or as written from the TypeScript. */
  readonly json?: string;
  /** The TypeScript the JSON is in step with. */
  readonly jsonFor?: string;
  readonly tab?: "typescript" | "json";
}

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
