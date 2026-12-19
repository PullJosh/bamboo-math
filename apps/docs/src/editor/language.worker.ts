/// <reference types="vite/client" />

// The editor's TypeScript, away from the page: it type-checks what's
// written, completes names and describes them on hover, against the
// packages' own declarations, and turns the draft into the program the
// runner runs.
//
// Each part of the draft is checked as a file of its own, after an import
// of every name in its scope that the reader doesn't see. The computation's
// file has the struct's code before it too, ending in `const input = …`, so
// its names and `input` are in scope with their types.

import ts from "typescript";

import {
  type Draft,
  type Problem,
  programOf,
} from "../components/example-code.ts";

/** A message to the worker. Each carries the draft as it is now. */
export type Request = { draft: Draft; id: number } & (
  | { type: "check" }
  | { part: keyof Draft; pos: number; type: "complete" }
  | { name: string; part: keyof Draft; pos: number; type: "describe" }
  | { part: keyof Draft; pos: number; type: "hover" }
  | { part: keyof Draft; pos: number; type: "signature" }
);

/** A problem TypeScript found, in a part's own text. */
export interface Diagnostic {
  from: number;
  message: string;
  severity: "error" | "info" | "warning";
  to: number;
}

/** What checking the draft found, and the program to run, if it parses. */
export interface Checked {
  diagnostics: Record<keyof Draft, Diagnostic[]>;
  /** The program, unless a part has a syntax error. */
  program?: { body: string; problems: Problem[] };
}

export interface Completion {
  kind: string;
  name: string;
  sortText: string;
}

/** A name, described: its type or signature, and its doc comment. */
export interface Description {
  documentation: string;
  signature: string;
}

export interface Hover extends Description {
  from: number;
  to: number;
}

/**
 * The signature of the call the caret is in the arguments of, split so the
 * argument being written can be shown apart.
 */
export interface SignatureHelp {
  /** Which argument the caret is in: an index into `parameters`. */
  active: number;
  /** The doc comment's first paragraph. */
  documentation: string;
  parameters: { documentation: string; text: string }[];
  /** What comes before the parameters, such as `solveFor(`. */
  prefix: string;
  /** What goes between parameters, such as `, `. */
  separator: string;
  /** What comes after them, such as `): Solving`. */
  suffix: string;
}

export interface Reply {
  id: number;
  result?: unknown;
  error?: string;
}

// The declarations TypeScript needs: the standard library, without the DOM,
// which the code doesn't run in, and the packages' own, as they're built.

const libraries = import.meta.glob<string>(
  [
    "../../node_modules/typescript/lib/lib.es5.d.ts",
    "../../node_modules/typescript/lib/lib.es20*.d.ts",
    "!../../node_modules/typescript/lib/lib.es20*.full.d.ts",
    "../../node_modules/typescript/lib/lib.decorators*.d.ts",
  ],
  { eager: true, import: "default", query: "?raw" },
);
const packages = {
  compute: import.meta.glob<string>(
    "../../../../packages/compute/dist/**/*.d.ts",
    {
      eager: true,
      import: "default",
      query: "?raw",
    },
  ),
  structs: import.meta.glob<string>(
    "../../../../packages/structs/dist/**/*.d.ts",
    {
      eager: true,
      import: "default",
      query: "?raw",
    },
  ),
};

const texts = new Map<string, string>();
for (const [path, text] of Object.entries(libraries)) {
  texts.set(`/lib/${path.split("/").at(-1)}`, text);
}
for (const [name, files] of Object.entries(packages)) {
  for (const [path, text] of Object.entries(files)) {
    // Kept at their paths in dist, folders and all, so the files' own
    // imports of each other resolve.
    texts.set(`/packages/${name}/${path.split("/dist/")[1]}`, text);
  }
}

const files = { compute: "/compute.ts", struct: "/struct.ts" } as const;
const versions = new Map<string, number>();

const options: ts.CompilerOptions = {
  lib: ["lib.es2022.d.ts"],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  // Code written here is short and rarely annotated: a parameter whose
  // type can't be inferred is `any`, not an error.
  noImplicitAny: false,
  paths: {
    "@bamboo-math/compute": ["/packages/compute/index.d.ts"],
    "@bamboo-math/structs": ["/packages/structs/index.d.ts"],
  },
  skipLibCheck: true,
  strict: true,
  target: ts.ScriptTarget.ES2022,
  types: [],
};

const service = ts.createLanguageService(
  {
    directoryExists: (path) =>
      [...texts.keys()].some((file) => file.startsWith(`${path}/`)),
    fileExists: (path) => texts.has(path),
    getCompilationSettings: () => options,
    getCurrentDirectory: () => "/",
    getDefaultLibFileName: () => "/lib/lib.es2022.d.ts",
    getScriptFileNames: () => Object.values(files),
    getScriptSnapshot: (path) => {
      const text = texts.get(path);
      return text === undefined
        ? undefined
        : ts.ScriptSnapshot.fromString(text);
    },
    getScriptVersion: (path) => String(versions.get(path) ?? 0),
    readFile: (path) => texts.get(path),
  },
  ts.createDocumentRegistry(),
);

/** The names each part has in scope, read from the packages' declarations. */
const scope = (() => {
  const probe = "/scope.ts";
  texts.set(
    probe,
    `import * as structs from "@bamboo-math/structs";\nimport * as compute from "@bamboo-math/compute";`,
  );
  const program = ts
    .createLanguageService(
      {
        fileExists: (path) => texts.has(path),
        getCompilationSettings: () => options,
        getCurrentDirectory: () => "/",
        getDefaultLibFileName: () => "/lib/lib.es2022.d.ts",
        getScriptFileNames: () => [probe],
        getScriptSnapshot: (path) => {
          const text = texts.get(path);
          return text === undefined
            ? undefined
            : ts.ScriptSnapshot.fromString(text);
        },
        getScriptVersion: () => "0",
        readFile: (path) => texts.get(path),
      },
      ts.createDocumentRegistry(),
    )
    .getProgram()!;
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(probe)!;
  const namesOf = (index: number) => {
    const statement = source.statements[index] as ts.ImportDeclaration;
    const module = checker.getSymbolAtLocation(statement.moduleSpecifier);
    return module
      ? checker
          .getExportsOfModule(module)
          .map((symbol) => symbol.name)
          .filter((name) => name !== "default")
      : [];
  };
  texts.delete(probe);
  const structs = namesOf(0);
  const computeNames = namesOf(1).filter((name) => !structs.includes(name));
  return { compute: computeNames, structs };
})();

const imports = {
  compute: `import { ${scope.structs.join(", ")} } from "@bamboo-math/structs"; import { ${scope.compute.join(", ")} } from "@bamboo-math/compute";\n`,
  struct: `import { ${scope.structs.join(", ")} } from "@bamboo-math/structs";\n`,
};

/** Where each part's own text starts in its file. */
const offsets = { compute: 0, struct: imports.struct.length };

/** The struct's code, with its last expression declared as `input`. */
function structAsInput(code: string): string {
  const file = ts.createSourceFile("struct.ts", code, ts.ScriptTarget.ES2022);
  const last = file.statements.at(-1);
  if (!last || !ts.isExpressionStatement(last)) return code;
  return `${code.slice(0, last.getStart(file))}const input = (${last.expression.getText(file)});${code.slice(last.end)}`;
}

/** Brings the files up to date with the draft. */
function update(draft: Draft) {
  const before = `${imports.compute}${structAsInput(draft.struct)}\n;\n`;
  offsets.compute = before.length;
  const next = {
    compute: before + draft.compute,
    struct: imports.struct + draft.struct,
  };
  for (const part of ["struct", "compute"] as const) {
    const path = files[part];
    if (texts.get(path) !== next[part]) {
      texts.set(path, next[part]);
      versions.set(path, (versions.get(path) ?? 0) + 1);
    }
  }
}

const severities: Record<ts.DiagnosticCategory, Diagnostic["severity"]> = {
  [ts.DiagnosticCategory.Error]: "error",
  [ts.DiagnosticCategory.Message]: "info",
  [ts.DiagnosticCategory.Suggestion]: "info",
  [ts.DiagnosticCategory.Warning]: "warning",
};

/** A part's diagnostics, in its own text, and whether it parses. */
function diagnosticsOf(draft: Draft, part: keyof Draft) {
  const path = files[part];
  const offset = offsets[part];
  const length = draft[part].length;
  const syntactic = service.getSyntacticDiagnostics(path);
  const all = [...syntactic, ...service.getSemanticDiagnostics(path)];
  const own = (diagnostic: ts.Diagnostic) =>
    diagnostic.start !== undefined && diagnostic.start >= offset;
  return {
    diagnostics: all.filter(own).map((diagnostic): Diagnostic => {
      const from = Math.min(diagnostic.start! - offset, length);
      return {
        from,
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
        severity: severities[diagnostic.category],
        to: Math.min(from + (diagnostic.length ?? 0), length),
      };
    }),
    parses: !syntactic.some(own),
  };
}

function check(draft: Draft): Checked {
  const struct = diagnosticsOf(draft, "struct");
  const compute = diagnosticsOf(draft, "compute");
  return {
    diagnostics: {
      compute: compute.diagnostics,
      struct: struct.diagnostics,
    },
    ...(struct.parses && compute.parses
      ? { program: programOf(draft, { report: true }) }
      : {}),
  };
}

function complete(part: keyof Draft, pos: number): Completion[] {
  const completions = service.getCompletionsAtPosition(
    files[part],
    pos + offsets[part],
    {},
  );
  return (completions?.entries ?? [])
    .filter((entry) => !entry.name.startsWith("__"))
    .map(({ kind, name, sortText }) => ({ kind, name, sortText }));
}

const text = (parts: ts.SymbolDisplayPart[] | undefined) =>
  ts.displayPartsToString(parts);

/** A doc comment as text, with its `@example`s and other tags left out. */
const documentationOf = (parts: ts.SymbolDisplayPart[] | undefined) =>
  text(parts).trim();

function describe(
  part: keyof Draft,
  pos: number,
  name: string,
): Description | undefined {
  const details = service.getCompletionEntryDetails(
    files[part],
    pos + offsets[part],
    name,
    {},
    undefined,
    {},
    undefined,
  );
  if (!details) return undefined;
  return {
    documentation: documentationOf(details.documentation),
    signature: text(details.displayParts),
  };
}

function hover(part: keyof Draft, pos: number): Hover | undefined {
  const info = service.getQuickInfoAtPosition(files[part], pos + offsets[part]);
  if (!info || info.textSpan.start < offsets[part]) return undefined;
  const from = info.textSpan.start - offsets[part];
  return {
    documentation: documentationOf(info.documentation),
    from,
    signature: text(info.displayParts),
    to: from + info.textSpan.length,
  };
}

function signature(part: keyof Draft, pos: number): SignatureHelp | undefined {
  const help = service.getSignatureHelpItems(
    files[part],
    pos + offsets[part],
    {},
  );
  const item = help?.items[help.selectedItemIndex];
  if (!help || !item) return undefined;
  const last = item.parameters.length - 1;
  return {
    // Past the last parameter, as in a rest parameter's arguments, the last.
    active: Math.min(help.argumentIndex, last),
    documentation: documentationOf(item.documentation)
      .split(/\n\s*\n/)[0]!
      .trim(),
    parameters: item.parameters.map((parameter) => ({
      // An `@param name - text` tag's text keeps its dash.
      documentation: documentationOf(parameter.documentation).replace(
        /^-\s*/,
        "",
      ),
      text: text(parameter.displayParts),
    })),
    prefix: text(item.prefixDisplayParts),
    separator: text(item.separatorDisplayParts),
    suffix: text(item.suffixDisplayParts),
  };
}

/**
 * The worker's global, typed by hand: the webworker library's types would
 * apply to the whole project and change the page's own DOM types.
 */
const worker = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage(reply: Reply): void;
};

worker.onmessage = ({ data: request }) => {
  try {
    update(request.draft);
    const result =
      request.type === "check"
        ? check(request.draft)
        : request.type === "complete"
          ? complete(request.part, request.pos)
          : request.type === "describe"
            ? describe(request.part, request.pos, request.name)
            : request.type === "signature"
              ? signature(request.part, request.pos)
              : hover(request.part, request.pos);
    worker.postMessage({ id: request.id, result });
  } catch (error) {
    worker.postMessage({ error: String(error), id: request.id });
  }
};
