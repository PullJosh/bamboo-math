// Runs TypeDoc over one package and returns what each of its entry points
// exports.

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  Application,
  type Context,
  Converter,
  type DeclarationReflection,
  type ProjectReflection,
  ReferenceReflection,
  ReflectionKind,
  type SomeType,
} from "typedoc";

import type { EntryPoint, Package } from "./packages.ts";

export interface ExtractedPackage {
  entryPoints: ExtractedEntryPoint[];
  pkg: Package;
  project: ProjectReflection;
}

export interface ExtractedEntryPoint {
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
  const project = await app.convert();
  if (!project) throw new Error(`TypeDoc couldn't convert ${pkg.name}.`);

  const modules =
    pkg.entryPoints.length === 1
      ? [project]
      : pkg.entryPoints.map((entryPoint) => moduleFor(project, entryPoint));

  return {
    entryPoints: pkg.entryPoints.map((entryPoint, i) => ({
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
