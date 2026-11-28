// Finds the public entry points of every package in `packages/`: one for each
// `exports` subpath that has types. A subpath reads from the package's
// TypeScript source when it can, so the reference updates as soon as a source
// file is saved. Packages whose source TypeScript can't read (a Svelte
// component) read from their built declarations instead.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const repoRoot = path.resolve(import.meta.dirname, "../../../..");
const packagesDir = path.join(repoRoot, "packages");

export interface Package {
  description: string | undefined;
  /** The package's directory name, such as `input`. */
  dirName: string;
  entryPoints: EntryPoint[];
  /** The package's name, such as `@math-libraries/input`. */
  name: string;
  /** The absolute path to the package's directory. */
  root: string;
  /** Where the entry points read from: `src` or `dist`. */
  sourceDir: string;
}

export interface EntryPoint {
  /** The absolute path to the file TypeDoc reads. */
  file: string;
  /** What an app imports, such as `@math-libraries/input/dom`. */
  importPath: string;
  packageName: string;
  /** The `exports` subpath, such as `.` or `./dom`. */
  subpath: string;
}

export function findPackages(): Package[] {
  return readdirSync(packagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(packagesDir, entry.name))
    .filter((root) => existsSync(path.join(root, "package.json")))
    .map(readPackage)
    .filter((pkg) => pkg.entryPoints.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

interface PackageJson {
  description?: string;
  exports?: Record<string, string | { types?: string }>;
  name: string;
  private?: boolean;
}

function readPackage(root: string): Package {
  const json = JSON.parse(
    readFileSync(path.join(root, "package.json"), "utf8"),
  ) as PackageJson;

  const typed = Object.entries(json.exports ?? {}).flatMap(
    ([subpath, target]) =>
      typeof target === "object" && target.types
        ? [{ subpath, types: target.types }]
        : [],
  );
  const sources = typed.map(({ types }) => sourceFor(root, types));
  // Read every entry point of a package from the same place, so that one
  // TypeDoc run sees one program. TypeScript can't read Svelte components, so
  // a package with any reads its built declarations.
  const fromSource =
    sources.every((file) => file !== undefined) && !hasSvelteFiles(root);

  const entryPoints = typed.map(({ subpath, types }, i) => ({
    file: fromSource ? sources[i]! : path.join(root, types),
    importPath:
      subpath === "." ? json.name : `${json.name}/${subpath.slice(2)}`,
    packageName: json.name,
    subpath,
  }));
  // The main entry point first, then the rest in alphabetical order.
  entryPoints.sort((a, b) =>
    a.subpath === "."
      ? -1
      : b.subpath === "."
        ? 1
        : a.subpath.localeCompare(b.subpath),
  );

  return {
    description: json.description,
    dirName: path.basename(root),
    entryPoints,
    name: json.name,
    root,
    sourceDir: path.join(root, fromSource ? "src" : "dist"),
  };
}

function hasSvelteFiles(root: string): boolean {
  const src = path.join(root, "src");
  return (
    existsSync(src) &&
    readdirSync(src, { recursive: true }).some((file) =>
      String(file).endsWith(".svelte"),
    )
  );
}

/** Maps a built declaration file (`./dist/dom/index.d.ts`) to its source. */
function sourceFor(root: string, types: string): string | undefined {
  const match = /^\.\/dist\/(.+)\.d\.ts$/.exec(types);
  if (!match) return undefined;
  return [".ts", ".tsx"]
    .map((extension) => path.join(root, "src", match[1] + extension))
    .find((file) => existsSync(file));
}
