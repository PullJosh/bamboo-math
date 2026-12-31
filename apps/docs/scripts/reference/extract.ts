// Runs TypeDoc over one package and returns what each of its entry points
// exports.

import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  Application,
  type Comment,
  type Context,
  Converter,
  type DeclarationReflection,
  makeRecursiveVisitor,
  type ProjectReflection,
  ReferenceReflection,
  type ReferenceType,
  type Reflection,
  ReflectionKind,
  type ReflectionSymbolId,
  type SomeType,
} from "typedoc";
import ts from "typescript";

import { type EntryPoint, type Package, repoRoot } from "./packages.ts";

export interface ExtractedPackage {
  entryPoints: ExtractedEntryPoint[];
  pkg: Package;
  project: ProjectReflection;
}

export interface ExtractedEntryPoint {
  /** The entry file's own comment, marked `@packageDocumentation`. */
  comment: Comment | undefined;
  entryPoint: EntryPoint;
  exports: Export[];
}

export interface Export {
  /** The name an app imports it by. */
  name: string;
  /** The declaration the name refers to, past any re-export. */
  reflection: DeclarationReflection;
}

export async function extractPackage(pkg: Package): Promise<ExtractedPackage> {
  const fromSource = pkg.sourceDir.endsWith("src");
  const tsconfig = fromSource
    ? path.join(pkg.root, "tsconfig.json")
    : declarationsTsconfig(pkg);
  const app = await Application.bootstrap({
    entryPoints: pkg.entryPoints.map((entryPoint) => entryPoint.file),
    entryPointStrategy: "resolve",
    tsconfig,
    excludeInternal: true,
    excludePrivate: true,
    // Unexported types and the like are a matter for a coverage check, not
    // for this generator.
    logLevel: "Error",
    // The packages' own typecheck reports type errors.
    skipErrorChecking: true,
    sort: ["alphabetical-ignoring-documents"],
  });
  app.converter.on(Converter.EVENT_CREATE_DECLARATION, findSvelteProps);
  app.converter.on(Converter.EVENT_RESOLVE_BEGIN, (context) =>
    convertUnexported(context),
  );
  const project = await app.convert();
  if (!project) throw new Error(`TypeDoc couldn't convert ${pkg.name}.`);

  const modules =
    pkg.entryPoints.length === 1
      ? [project]
      : pkg.entryPoints.map((entryPoint) => moduleFor(project, entryPoint));

  return {
    entryPoints: pkg.entryPoints.map((entryPoint, i) => ({
      comment: modules[i]!.comment,
      entryPoint,
      exports: (modules[i]!.children ?? []).flatMap((child) => {
        const reflection =
          child instanceof ReferenceReflection
            ? child.getTargetReflectionDeep()
            : child;
        return reflection.isDeclaration()
          ? [{ name: child.name, reflection }]
          : [];
      }),
    })),
    pkg,
    project,
  };
}

/**
 * Writes a TypeScript project holding just a package's built declarations,
 * which its own project doesn't include.
 */
function declarationsTsconfig(pkg: Package): string {
  const dir = path.join(
    import.meta.dirname,
    "../../node_modules/.cache/reference",
  );
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${pkg.dirName}.tsconfig.json`);
  const config = {
    compilerOptions: {
      module: "ESNext",
      moduleResolution: "bundler",
      skipLibCheck: true,
      strict: true,
      target: "ES2022",
    },
    files: pkg.entryPoints.map((entryPoint) => entryPoint.file),
  };
  writeFileSync(file, JSON.stringify(config, null, 2));
  return file;
}

/**
 * The props each Svelte component takes. svelte-package declares a component
 * as a constant of an internal type, so TypeDoc alone shows nothing useful;
 * its props are the `props` of the options its constructor takes.
 */
export const svelteComponentProps = new WeakMap<
  DeclarationReflection,
  SomeType
>();

function findSvelteProps(context: Context, reflection: DeclarationReflection) {
  if (!reflection.kindOf(ReflectionKind.Variable)) return;
  const symbol = context.getSymbolFromReflection(reflection);
  const declaration = symbol?.declarations?.[0];
  if (
    !symbol ||
    !declaration?.getSourceFile().fileName.endsWith(".svelte.d.ts")
  ) {
    return;
  }
  const checker = context.checker;
  const construct = checker.getTypeOfSymbol(symbol).getConstructSignatures()[0];
  const options = construct?.getParameters()[0];
  if (!options) return;
  const props = checker.getTypeOfSymbol(options).getProperty("props");
  if (!props) return;
  const propsType = checker.getNonNullableType(checker.getTypeOfSymbol(props));
  svelteComponentProps.set(
    reflection,
    context.converter.convertType(context, propsType),
  );
}

/**
 * Types the package declares but doesn't export from an entry point, which
 * the pages expand where they're used instead of linking to (root ADR 0004
 * keeps types authors never name out of the entry).
 */
const unexported = new WeakSet<Reflection>();

/** The unexported declaration `type` names, if it names one. */
export function unexportedTarget(
  type: SomeType | undefined,
): DeclarationReflection | undefined {
  if (type?.type !== "reference" || type.refersToTypeParameter) return;
  const target = type.reflection;
  return target?.isDeclaration() && unexported.has(target) ? target : undefined;
}

/**
 * Converts every type the package's exports refer to but no entry point
 * exports, so references to them resolve. TypeDoc would otherwise know only
 * their names. The declarations are kept out of the project's children, so
 * they're never listed as exports.
 */
function convertUnexported(context: Context) {
  const project = context.project;
  const holder = context.createDeclarationReflection(
    ReflectionKind.Namespace,
    undefined,
    undefined,
    "unexported",
  );
  const inner = context.withScope(holder);
  const tried = new Set<string>();
  for (;;) {
    const missing = brokenReferences(project).filter((reference) => {
      const id = reference.symbolId;
      if (!id?.fileName) return false;
      // A workspace package another one depends on is reached through a
      // node_modules link; its real path is in the workspace.
      const file = realPath(id.fileName);
      if (file.includes(`${path.sep}node_modules${path.sep}`)) return false;
      // Types from the other workspace packages too: a property inherited
      // from one can have an unexported type of its own.
      if (!file.startsWith(repoRoot + path.sep)) return false;
      const key = `${file}:${id.qualifiedName}`;
      if (tried.has(key)) return false;
      tried.add(key);
      return true;
    });
    if (missing.length === 0) break;
    for (const reference of missing) {
      const found = symbolFor(inner, reference.symbolId!);
      if (found) context.converter.convertSymbol(inner, found);
      inner.setActiveProgram(undefined);
    }
  }
  holder.traverse(function mark(child) {
    unexported.add(child);
    child.traverse(mark);
    return true;
  });
  project.children = project.children?.filter((child) => child !== holder);
}

/** Every reference in the project to a type TypeDoc has no reflection for. */
function brokenReferences(project: ProjectReflection): ReferenceType[] {
  const found: ReferenceType[] = [];
  const visitor = makeRecursiveVisitor({
    reference(type) {
      if (!type.refersToTypeParameter && !type.reflection) found.push(type);
    },
    reflection(type) {
      visitReflection(type.declaration);
    },
  });
  const seen = new Set<Reflection>();
  function visitReflection(reflection: Reflection) {
    if (seen.has(reflection)) return;
    seen.add(reflection);
    if (reflection.isDeclaration() || reflection.isParameter()) {
      reflection.type?.visit(visitor);
    }
    if (reflection.isDeclaration() || reflection.isSignature()) {
      reflection.typeParameters?.forEach((parameter) => {
        parameter.type?.visit(visitor);
        parameter.default?.visit(visitor);
      });
    }
    if (reflection.isSignature()) reflection.type?.visit(visitor);
    reflection.traverse((child) => {
      visitReflection(child);
      return true;
    });
  }
  visitReflection(project);
  return found;
}

/**
 * The symbol a reference's id names, found in its source file. Leaves the
 * file's program active on `context`, for converting the symbol.
 */
function symbolFor(
  context: Context,
  id: ReflectionSymbolId,
): ts.Symbol | undefined {
  // TypeDoc maps an id through declaration maps to the source file, but a
  // package that reads another's built declarations has only those.
  const source = realPath(id.fileName!);
  const built = source
    .replace(`${path.sep}src${path.sep}`, `${path.sep}dist${path.sep}`)
    .replace(/\.(ts|tsx)$/, ".d.ts");
  let program: ts.Program | undefined;
  let sourceFile: ts.SourceFile | undefined;
  for (const candidate of context.programs) {
    sourceFile =
      candidate.getSourceFile(source) ?? candidate.getSourceFile(built);
    if (sourceFile) {
      program = candidate;
      break;
    }
  }
  if (!program || !sourceFile) return undefined;
  context.setActiveProgram(program);
  const names = id.qualifiedName.split(".");
  let statements: readonly ts.Statement[] = sourceFile.statements;
  let symbol: ts.Symbol | undefined;
  for (const name of names) {
    const declaration = statements.find(
      (statement): statement is ts.DeclarationStatement =>
        (ts.isInterfaceDeclaration(statement) ||
          ts.isTypeAliasDeclaration(statement) ||
          ts.isClassDeclaration(statement) ||
          ts.isEnumDeclaration(statement) ||
          ts.isModuleDeclaration(statement)) &&
        statement.name?.getText() === name,
    );
    if (!declaration?.name) return undefined;
    symbol = context.getSymbolAtLocation(declaration.name);
    statements =
      ts.isModuleDeclaration(declaration) &&
      declaration.body &&
      ts.isModuleBlock(declaration.body)
        ? declaration.body.statements
        : [];
  }
  return symbol;
}

function moduleFor(project: ProjectReflection, entryPoint: EntryPoint) {
  const module = project
    .getChildrenByKind(ReflectionKind.Module)
    .find((child) =>
      child.sources?.some(
        (source) => path.resolve(source.fullFileName) === entryPoint.file,
      ),
    );
  if (!module) {
    throw new Error(`TypeDoc found no module for ${entryPoint.importPath}.`);
  }
  return module;
}

/** A file's real path, or the path as given if it can't be resolved. */
function realPath(file: string): string {
  try {
    return realpathSync(file);
  } catch {
    return path.resolve(file);
  }
}
