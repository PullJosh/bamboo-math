// Finds how the packages' exports use each other, for the Connections page.
//
// TypeDoc only knows the types in an export's signature, so this reads the
// packages' source with TypeScript instead: every name an export's declaration
// mentions is a connection to what it names. All the packages are read as one
// program, with their imports of each other resolved to source, so an export
// is the same symbol wherever it's used.

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

/**
 * How one export uses another: `type` if its declaration names it as a type,
 * `code` if its code calls or reads it, and `private` if it only gets there
 * through declarations that aren't exported.
 */
export type ConnectionKind = "code" | "private" | "type";

export interface Connection<Id> {
  from: Id;
  kind: ConnectionKind;
  to: Id;
  /** For a private connection, the unexported names it goes through. */
  via?: string[];
}

export interface ConnectionsEntryPoint<Id> {
  /** What each export is called in the connections, by its name. */
  exports: Map<string, Id>;
  /** The source file, which may export from Svelte components. */
  file: string;
  importPath: string;
}

/** The JSON the Connections page draws. */
export interface ConnectionsFile {
  /** The ends are indexes into `exports`. */
  connections: Connection<number>[];
  exports: ConnectedExport[];
}

export interface ConnectedExport {
  declaration: string;
  /** The first paragraph of its doc comment, as plain text. */
  description: string;
  importPath: string;
  kind: string;
  name: string;
  /** Its package's directory name, such as `input`. */
  package: string;
  url: string;
}

/** The last program, which the next one reuses the unchanged files of. */
let previous: ts.Program | undefined;
const sourceFiles = new Map<string, { file: ts.SourceFile; time: number }>();

export function findConnections<Id>(
  entryPoints: ConnectionsEntryPoint<Id>[],
): Connection<Id>[] {
  const program = readProgram(entryPoints);
  const checker = program.getTypeChecker();

  const ids = new Map<ts.Symbol, Id>();
  for (const { exports, file, importPath } of entryPoints) {
    const module = checker.getSymbolAtLocation(program.getSourceFile(file)!);
    const symbols = new Map(
      (module ? checker.getExportsOfModule(module) : []).map((symbol) => [
        symbol.name,
        resolveAlias(checker, symbol),
      ]),
    );
    for (const [name, id] of exports) {
      const symbol = symbols.get(name);
      if (!symbol) throw new Error(`${importPath} doesn't export ${name}.`);
      ids.set(symbol, id);
    }
  }

  const usesOf = memoize((symbol: ts.Symbol) => findUses(program, symbol));
  const connections: Connection<Id>[] = [];
  for (const [symbol, from] of ids) {
    const found = new Set([symbol]);
    let unexported: { symbol: ts.Symbol; via: string[] }[] = [];
    for (const [used, kind] of usesOf(symbol)) {
      if (ids.has(used)) {
        found.add(used);
        connections.push({ from, kind, to: ids.get(used)! });
      } else unexported.push({ symbol: used, via: [used.name] });
    }
    // Breadth first, so each export is reached by the shortest way to it.
    const followed = new Set<ts.Symbol>();
    while (unexported.length > 0) {
      const next: typeof unexported = [];
      for (const { symbol: helper, via } of unexported) {
        if (followed.has(helper)) continue;
        followed.add(helper);
        for (const used of usesOf(helper).keys()) {
          if (!ids.has(used)) {
            next.push({ symbol: used, via: [...via, used.name] });
          } else if (!found.has(used)) {
            found.add(used);
            connections.push({
              from,
              kind: "private",
              to: ids.get(used)!,
              via,
            });
          }
        }
      }
      unexported = next;
    }
  }
  return connections;
}

function readProgram(
  entryPoints: { file: string; importPath: string }[],
): ts.Program {
  const options: ts.CompilerOptions = {
    jsx: ts.JsxEmit.ReactJSX,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    noEmit: true,
    paths: Object.fromEntries(
      entryPoints.map(({ file, importPath }) => [importPath, [file]]),
    ),
    skipLibCheck: true,
    strict: true,
    target: ts.ScriptTarget.ES2022,
    types: [],
  };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile } = host;
  // TypeScript looks for an import of `./MathInput.svelte` in
  // `./MathInput.svelte.ts`, which stands for the component's script here.
  host.fileExists = (file) =>
    fileExists(file) || svelteFileFor(file) !== undefined;
  host.readFile = (file) => {
    const svelte = svelteFileFor(file);
    return svelte ? svelteScript(readFileSync(svelte, "utf8")) : readFile(file);
  };
  host.getSourceFile = (fileName, languageVersion) => {
    const onDisk = svelteFileFor(fileName) ?? fileName;
    const time = statSync(onDisk, { throwIfNoEntry: false })?.mtimeMs;
    if (time === undefined) return undefined;
    const cached = sourceFiles.get(fileName);
    if (cached?.time === time) return cached.file;
    const text = host.readFile(fileName) ?? "";
    const file = ts.createSourceFile(fileName, text, languageVersion, true);
    sourceFiles.set(fileName, { file, time });
    return file;
  };
  previous = ts.createProgram(
    entryPoints.map(({ file }) => file),
    options,
    host,
    previous,
  );
  return previous;
}

/** The Svelte component that `file` stands for, if it does. */
function svelteFileFor(file: string): string | undefined {
  if (!file.endsWith(".svelte.ts") || existsSync(file)) return undefined;
  const svelte = file.slice(0, -".ts".length);
  return existsSync(svelte) ? svelte : undefined;
}

/** A Svelte component as a module: its scripts, its generics and an export. */
function svelteScript(source: string): string {
  // A component's doc comment has scripts of its own, in its examples.
  const markup = source.replace(/<!--[\s\S]*?-->/g, "");
  const scripts = [
    ...markup.matchAll(/<script((?:[^>"]|"[^"]*")*)>([\s\S]*?)<\/script>/g),
  ];
  const generics = scripts
    .map(([, attributes]) => /generics="([^"]*)"/.exec(attributes!)?.[1])
    .find((found) => found !== undefined);
  return [
    ...scripts.map(([, , code]) => code),
    // `const` is only allowed on a function's type parameters.
    generics
      ? `type Generics<${generics.replace(/\bconst /g, "")}> = unknown;`
      : "",
    "const component = {};",
    "export default component;",
  ].join("\n");
}

/** The workspace's top-level declarations that a symbol's own mention. */
function findUses(
  program: ts.Program,
  symbol: ts.Symbol,
): Map<ts.Symbol, "code" | "type"> {
  const checker = program.getTypeChecker();
  const uses = new Map<ts.Symbol, "code" | "type">();

  function add(mentioned: ts.Symbol | undefined, kind: "code" | "type") {
    if (!mentioned) return;
    const used = resolveAlias(checker, mentioned);
    if (used === symbol || uses.get(used) === "type") return;
    if (ownDeclarations(program, used).length > 0) uses.set(used, kind);
  }

  /** Adds what an inferred type names, which the source doesn't write. */
  function addInferred(type: ts.Type, depth = 0) {
    if (depth > 3) return;
    if (type.aliasSymbol) {
      add(type.aliasSymbol, "type");
      type.aliasTypeArguments?.forEach((each) => addInferred(each, depth + 1));
    } else if (type.isUnionOrIntersection()) {
      type.types.forEach((each) => addInferred(each, depth + 1));
    } else {
      add(type.symbol, "type");
      if (isTypeReference(type)) {
        checker
          .getTypeArguments(type)
          .forEach((each) => addInferred(each, depth + 1));
      }
    }
  }

  function visit(node: ts.Node, inBody: boolean, inType: boolean) {
    if (ts.isIdentifier(node)) {
      const mentioned = ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node);
      add(mentioned, inType && !inBody ? "type" : "code");
      return;
    }
    const body = ts.isFunctionLike(node) && "body" in node && node.body;
    if (body && !node.type && !inBody) {
      const signature = checker.getSignatureFromDeclaration(node);
      if (signature) addInferred(checker.getReturnTypeOfSignature(signature));
    }
    const isType =
      inType ||
      ts.isTypeNode(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isHeritageClause(node);
    ts.forEachChild(node, (child) =>
      visit(child, inBody || child === body, isType),
    );
  }

  for (const declaration of ownDeclarations(program, symbol)) {
    const file = declaration.getSourceFile();
    if (isSvelteComponent(declaration)) {
      // A component is its whole script.
      for (const statement of file.statements) {
        if (!ts.isImportDeclaration(statement)) visit(statement, false, false);
      }
      continue;
    }
    if (ts.isVariableDeclaration(declaration) && !declaration.type) {
      addInferred(checker.getTypeAtLocation(declaration));
    }
    visit(declaration, false, false);
  }
  return uses;
}

function isSvelteComponent(declaration: ts.Declaration): boolean {
  return (
    declaration.getSourceFile().fileName.endsWith(".svelte.ts") &&
    ts.isVariableDeclaration(declaration) &&
    declaration.name.getText() === "component"
  );
}

/**
 * A symbol's declarations at the top level of the workspace's files. That
 * leaves out parameters, members and libraries, and the additions another
 * package makes to an interface with `declare module`.
 */
function ownDeclarations(
  program: ts.Program,
  symbol: ts.Symbol,
): ts.Declaration[] {
  return (symbol.declarations ?? []).filter((declaration) => {
    const file = declaration.getSourceFile();
    if (
      program.isSourceFileDefaultLibrary(file) ||
      file.fileName.includes("/node_modules/")
    ) {
      return false;
    }
    let parent = declaration.parent as ts.Node | undefined;
    while (
      parent &&
      (ts.isBindingElement(parent) ||
        ts.isObjectBindingPattern(parent) ||
        ts.isArrayBindingPattern(parent) ||
        ts.isVariableDeclaration(parent) ||
        ts.isVariableDeclarationList(parent) ||
        ts.isVariableStatement(parent))
    ) {
      parent = parent.parent;
    }
    return parent !== undefined && ts.isSourceFile(parent);
  });
}

function resolveAlias(checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol {
  return symbol.flags & ts.SymbolFlags.Alias
    ? checker.getAliasedSymbol(symbol)
    : symbol;
}

function isTypeReference(type: ts.Type): type is ts.TypeReference {
  return (
    (type.flags & ts.TypeFlags.Object) !== 0 &&
    ((type as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference) !== 0
  );
}

function memoize<K, V>(compute: (key: K) => V): (key: K) => V {
  const results = new Map<K, V>();
  return (key) => {
    if (!results.has(key)) results.set(key, compute(key));
    return results.get(key)!;
  };
}

/** Where an entry point's source is, for one read from its declarations. */
export function sourceOf(file: string): string {
  const source = file
    .replace(`${path.sep}dist${path.sep}`, `${path.sep}src${path.sep}`)
    .replace(/\.d\.ts$/, "");
  return (
    [source, `${source}.ts`, `${source}.tsx`].find((candidate) =>
      existsSync(candidate),
    ) ?? file
  );
}
