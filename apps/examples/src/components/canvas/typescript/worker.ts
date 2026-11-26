// A TypeScript language service for the canvas's code boxes, off the main
// thread. Each code box is one virtual file: a prefix that imports a
// package's exports and gives the expression its expected type, the box's
// code, and a suffix. Offsets in and out are the code's own: the prefix is
// added and taken off here.
import ts from "typescript";
import type { Request, Response } from "./protocol";

// The standard library, and the type declarations of the packages the boxes
// import, as their built `dist` has them.
const libFiles = import.meta.glob<string>(
  [
    "../../../../node_modules/typescript/lib/lib.es*.d.ts",
    "../../../../node_modules/typescript/lib/lib.decorators*.d.ts",
  ],
  { eager: true, import: "default", query: "?raw" },
);
const packageFiles = import.meta.glob<string>(
  [
    "../../../../../../packages/structs/dist/**/*.d.ts",
    "../../../../../../packages/strands/dist/**/*.d.ts",
    "../../../../../../packages/parse/dist/**/*.d.ts",
  ],
  { eager: true, import: "default", query: "?raw" },
);
const standardSchema = import.meta.glob<string>(
  "../../../../../../packages/strands/node_modules/@standard-schema/spec/dist/index.d.ts",
  { eager: true, import: "default", query: "?raw" },
);

/** Files that never change, by path in the virtual file system. */
const staticFiles = new Map<string, string>();
for (const [key, text] of Object.entries(libFiles)) {
  staticFiles.set(`/lib/${key.split("/").pop()}`, text);
}
for (const [key, text] of Object.entries(packageFiles)) {
  const [, name, rest] = /packages\/([^/]+)\/dist\/(.*)$/.exec(key)!;
  staticFiles.set(`/node_modules/@math-libraries/${name}/dist/${rest}`, text);
}
for (const name of ["structs", "strands", "parse"]) {
  staticFiles.set(
    `/node_modules/@math-libraries/${name}/package.json`,
    JSON.stringify({
      name: `@math-libraries/${name}`,
      types: "./dist/index.d.ts",
    }),
  );
}
for (const text of Object.values(standardSchema)) {
  staticFiles.set("/node_modules/@standard-schema/spec/dist/index.d.ts", text);
}
staticFiles.set(
  "/node_modules/@standard-schema/spec/package.json",
  JSON.stringify({ name: "@standard-schema/spec", types: "./dist/index.d.ts" }),
);

const directories = new Set<string>(["/"]);
for (const path of staticFiles.keys()) {
  const parts = path.split("/");
  for (let i = 2; i < parts.length; i++) {
    directories.add(parts.slice(0, i).join("/"));
  }
}

interface CodeFile {
  prefix: string;
  code: string;
  suffix: string;
  version: number;
}

/** The code boxes' files, by path. */
const codeFiles = new Map<string, CodeFile>();

const textOf = (file: CodeFile) => file.prefix + file.code + file.suffix;

function readFile(path: string): string | undefined {
  const file = codeFiles.get(path);
  return file ? textOf(file) : staticFiles.get(path);
}

const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ["lib.es2022.d.ts"],
  strict: true,
  skipLibCheck: true,
  types: [],
  noEmit: true,
};

const host: ts.LanguageServiceHost = {
  getCompilationSettings: () => options,
  getScriptFileNames: () => [...codeFiles.keys()],
  getScriptVersion: (path) => String(codeFiles.get(path)?.version ?? 0),
  getScriptSnapshot: (path) => {
    const text = readFile(path);
    return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
  },
  getCurrentDirectory: () => "/",
  getDefaultLibFileName: () => "/lib/lib.d.ts",
  fileExists: (path) => readFile(path) !== undefined,
  readFile,
  directoryExists: (path) => directories.has(path.replace(/\/$/, "")),
  getDirectories: () => [],
};

const service = ts.createLanguageService(host, ts.createDocumentRegistry());

const flatten = (text: string | ts.DiagnosticMessageChain) =>
  ts.flattenDiagnosticMessageText(text, "\n");

const partsText = (parts: readonly ts.SymbolDisplayPart[] | undefined) =>
  ts.displayPartsToString(parts as ts.SymbolDisplayPart[] | undefined);

/** Handles a request, returning what to answer it with. */
function handle(request: Request): Response["result"] {
  if (request.type === "transpile") {
    // The code alone, as an expression: `(…);` once compiled, without the
    // `"use strict"` TypeScript puts before a script.
    return ts
      .transpileModule(`(${request.code}\n)`, {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
        reportDiagnostics: false,
      })
      .outputText.replace(/^\s*"use strict";\s*/, "");
  }
  if (request.type === "update") {
    const { file, prefix, code, suffix } = request;
    const previous = codeFiles.get(file);
    codeFiles.set(file, {
      prefix,
      code,
      suffix,
      version: (previous?.version ?? 0) + 1,
    });
    return null;
  }
  if (request.type === "remove") {
    codeFiles.delete(request.file);
    return null;
  }

  const file = codeFiles.get(request.file);
  if (!file) return null;
  const shift = file.prefix.length;

  switch (request.type) {
    case "diagnostics": {
      const all = [
        ...service.getSyntacticDiagnostics(request.file),
        ...service.getSemanticDiagnostics(request.file),
      ];
      return all.flatMap((diagnostic) => {
        if (diagnostic.start === undefined) return [];
        const from = Math.max(0, diagnostic.start - shift);
        const to = Math.min(
          file.code.length,
          diagnostic.start + (diagnostic.length ?? 0) - shift,
        );
        return [
          {
            from: Math.min(from, file.code.length),
            to: Math.max(from, to),
            message: flatten(diagnostic.messageText),
            severity:
              diagnostic.category === ts.DiagnosticCategory.Error
                ? "error"
                : "warning",
          },
        ];
      });
    }
    case "completions": {
      const completions = service.getCompletionsAtPosition(
        request.file,
        request.offset + shift,
        {
          includeCompletionsWithInsertText: true,
          includeCompletionsWithSnippetText: false,
        },
      );
      if (!completions) return null;
      return completions.entries.map((entry) => ({
        name: entry.name,
        kind: entry.kind,
        sortText: entry.sortText,
        insertText: entry.insertText,
        source: entry.source,
        data: entry.data,
        replacement: entry.replacementSpan && {
          from: entry.replacementSpan.start - shift,
          to:
            entry.replacementSpan.start + entry.replacementSpan.length - shift,
        },
      }));
    }
    case "details": {
      const details = service.getCompletionEntryDetails(
        request.file,
        request.offset + shift,
        request.name,
        {},
        request.source,
        {},
        request.data as ts.CompletionEntryData | undefined,
      );
      if (!details) return null;
      return {
        signature: partsText(details.displayParts),
        documentation: partsText(details.documentation),
      };
    }
    case "quickInfo": {
      const info = service.getQuickInfoAtPosition(
        request.file,
        request.offset + shift,
      );
      if (!info || info.textSpan.start < shift) return null;
      return {
        from: info.textSpan.start - shift,
        to: info.textSpan.start + info.textSpan.length - shift,
        signature: partsText(info.displayParts),
        documentation: partsText(info.documentation),
      };
    }
    case "signatureHelp": {
      const help = service.getSignatureHelpItems(
        request.file,
        request.offset + shift,
        {},
      );
      if (!help || help.applicableSpan.start < shift) return null;
      const item = help.items[help.selectedItemIndex];
      if (!item) return null;
      const parameters = item.parameters.map((p) => partsText(p.displayParts));
      return {
        prefix: partsText(item.prefixDisplayParts),
        parameters,
        separator: partsText(item.separatorDisplayParts),
        suffix: partsText(item.suffixDisplayParts),
        active: help.argumentIndex,
        documentation: partsText(
          item.parameters[help.argumentIndex]?.documentation ??
            item.documentation,
        ),
        overloads: help.items.length,
      };
    }
  }
}

self.onmessage = ({ data }: MessageEvent<Request>) => {
  let result: Response["result"] = null;
  try {
    result = handle(data);
  } catch (error) {
    console.warn(error);
  }
  self.postMessage({ id: data.id, result } satisfies Response);
};
