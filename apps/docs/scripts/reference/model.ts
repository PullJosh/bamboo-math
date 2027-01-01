// Decides which page documents each export, and where it lives.
//
// An export gets one page, in the package that declares it. A package that
// re-exports another package's export (as `input` does with `strands`) lists
// it and links to that page, so each declaration is documented once.

import type {
  Comment,
  DeclarationReflection,
  Reflection,
  ReflectionSymbolId,
} from "typedoc";

import type { ExtractedPackage } from "./extract.ts";
import type { EntryPoint, Package } from "./packages.ts";

import { kindName } from "./kinds.ts";

export const referenceRoot = "/reference";

export interface Site {
  packages: SitePackage[];
  /** The page and anchor that document a reflection, if any. */
  urlFor(reflection: Reflection): string | undefined;
  /**
   * The page and anchor for a name as a comment writes it, such as
   * `createInput` or `Input.act`. A comment can name an export its file
   * doesn't import, which TypeDoc can't resolve. Gives nothing for a name
   * that several exports share.
   */
  urlForName(name: string): string | undefined;
  urlForSymbol(symbolId: ReflectionSymbolId): string | undefined;
}

export interface SitePackage {
  entryPoints: SiteEntryPoint[];
  pkg: Package;
  /** The page that lists all of the package's exports. */
  url: string;
}

export interface SiteEntryPoint {
  /** The entry file's own comment, which introduces its section. */
  comment: Comment | undefined;
  entryPoint: EntryPoint;
  /** The exports this entry point documents on pages of its own. */
  pages: ExportPage[];
  /** Exports documented on another entry point's pages. */
  reexports: { name: string; page: ExportPage }[];
  /** Its package's page, or for an entry point such as `./dom`, its section. */
  url: string;
}

export interface ExportPage {
  /** Every other name and entry point the declaration is exported from. */
  aliases: { entryPoint: EntryPoint; name: string }[];
  entryPoint: EntryPoint;
  name: string;
  reflection: DeclarationReflection;
  /** The page's path below the pages directory, without an extension. */
  route: string;
  url: string;
}

interface Occurrence {
  entryPoint: EntryPoint;
  key: string;
  name: string;
  own: boolean;
  qualifiedName: string | undefined;
  reflection: DeclarationReflection;
}

export function buildSite(extracted: ExtractedPackage[]): Site {
  const occurrences: Occurrence[] = extracted.flatMap(({ entryPoints }) =>
    entryPoints.flatMap(({ entryPoint, exports }) =>
      exports.map(({ name, reflection }) => {
        const symbolId =
          reflection.project.getSymbolIdFromReflection(reflection);
        return {
          entryPoint,
          key: symbolKey(reflection, symbolId),
          name,
          own: symbolId?.packageName === entryPoint.packageName,
          qualifiedName: symbolId?.qualifiedName,
          reflection,
        };
      }),
    ),
  );

  const byKey = new Map<string, Occurrence[]>();
  for (const occurrence of occurrences) {
    const group = byKey.get(occurrence.key) ?? [];
    group.push(occurrence);
    byKey.set(occurrence.key, group);
  }

  // The occurrence each declaration's page is built from.
  const canonical = new Map<string, Occurrence>();
  for (const [key, group] of byKey) {
    canonical.set(key, pickCanonical(group));
  }

  const pageByKey = new Map<string, ExportPage>();
  const pageByReflection = new Map<Reflection, ExportPage>();
  const sitePackages: SitePackage[] = extracted.map(({ entryPoints, pkg }) => ({
    entryPoints: entryPoints.map(({ comment, entryPoint }) => {
      const own = [...canonical.values()].filter(
        (occurrence) => occurrence.entryPoint === entryPoint,
      );
      const directory = entryPointDirectory(pkg, entryPoint);
      const slugs = assignSlugs(own, reservedSlugs(pkg, entryPoint));
      const pages = own.map((occurrence, i): ExportPage => {
        const route = `${directory}/${slugs[i]}`;
        return {
          aliases: byKey
            .get(occurrence.key)!
            // A value and a type merged under one name are one export.
            .filter(
              (other) =>
                other.entryPoint !== occurrence.entryPoint ||
                other.name !== occurrence.name,
            )
            .map((other) => ({
              entryPoint: other.entryPoint,
              name: other.name,
            })),
          entryPoint,
          name: occurrence.name,
          reflection: occurrence.reflection,
          route,
          url: `/${route}`,
        };
      });
      pages.forEach((page, i) => pageByKey.set(own[i]!.key, page));
      return {
        comment,
        entryPoint,
        pages,
        reexports: [],
        url:
          entryPoint.subpath === "."
            ? packageUrl(pkg)
            : `${packageUrl(pkg)}#${anchor(entryPoint.importPath)}`,
      };
    }),
    pkg,
    url: packageUrl(pkg),
  }));

  for (const occurrence of occurrences) {
    const page = pageByKey.get(occurrence.key)!;
    pageByReflection.set(occurrence.reflection, page);
    const owner = canonical.get(occurrence.key)!;
    if (owner === occurrence) continue;
    // A value and a type merged under one name are one export, on one page.
    if (
      owner.entryPoint === occurrence.entryPoint &&
      owner.name === occurrence.name
    ) {
      continue;
    }
    const siteEntryPoint = sitePackages
      .flatMap((sitePackage) => sitePackage.entryPoints)
      .find((candidate) => candidate.entryPoint === occurrence.entryPoint)!;
    siteEntryPoint.reexports.push({ name: occurrence.name, page });
  }

  function urlFor(reflection: Reflection): string | undefined {
    const page =
      pageByReflection.get(reflection) ??
      (reflection.isDeclaration()
        ? pageByKey.get(
            symbolKey(
              reflection,
              reflection.project.getSymbolIdFromReflection(reflection),
            ),
          )
        : undefined);
    if (page) return page.url;
    // A member, signature or parameter: link to its place on the page of the
    // export it belongs to.
    const parent = reflection.parent;
    if (!parent || parent.isProject()) return undefined;
    const parentUrl = urlFor(parent);
    if (!parentUrl) return undefined;
    if (!reflection.isDeclaration() || parentUrl.includes("#"))
      return parentUrl;
    return `${parentUrl}#${anchor(reflection.name)}`;
  }

  const pagesByName = new Map<string, ExportPage[]>();
  for (const page of pageByKey.values()) {
    const named = pagesByName.get(page.name) ?? [];
    pagesByName.set(page.name, [...named, page]);
  }

  function urlForName(name: string): string | undefined {
    const [exported, member, ...rest] = name.replace(/\(\)$/, "").split(".");
    const pages = pagesByName.get(exported!) ?? [];
    if (pages.length !== 1 || rest.length > 0) return undefined;
    const { reflection, url } = pages[0]!;
    if (member === undefined) return url;
    return reflection.children?.some((child) => child.name === member)
      ? `${url}#${anchor(member)}`
      : undefined;
  }

  return {
    packages: sitePackages,
    urlFor,
    urlForName,
    urlForSymbol: (symbolId) => pageByKey.get(keyFromSymbolId(symbolId))?.url,
  };
}

/**
 * Prefers the package that declares the export, its main entry point, and the
 * name it was declared with.
 */
function pickCanonical(group: Occurrence[]): Occurrence {
  const score = (occurrence: Occurrence) =>
    (occurrence.own ? 4 : 0) +
    (occurrence.entryPoint.subpath === "." ? 2 : 0) +
    (occurrence.name === occurrence.qualifiedName ? 1 : 0);
  return group.reduce((best, occurrence) =>
    score(occurrence) > score(best) ? occurrence : best,
  );
}

/**
 * Identifies a declaration across packages. A package read from source and a
 * package reading its built declarations agree on it, because the built
 * declarations map back to the same source file.
 */
function symbolKey(
  reflection: DeclarationReflection,
  symbolId: ReflectionSymbolId | undefined,
): string {
  if (symbolId) return keyFromSymbolId(symbolId);
  return `${reflection.project.name}:${reflection.getFullName()}`;
}

function keyFromSymbolId(symbolId: ReflectionSymbolId): string {
  const file = symbolId.packagePath
    .replace(/^(src|dist)\//, "")
    .replace(/(\.d)?\.(ts|tsx|mts|cts)$/, "");
  return `${symbolId.packageName}:${file}:${symbolId.qualifiedName}`;
}

function packageUrl(pkg: Package): string {
  return `${referenceRoot}/${pkg.dirName}`;
}

/** Where an entry point's export pages are, below the pages directory. */
function entryPointDirectory(pkg: Package, entryPoint: EntryPoint): string {
  const subpath =
    entryPoint.subpath === "." ? "" : `/${entryPoint.subpath.slice(2)}`;
  return `${packageUrl(pkg).slice(1)}${subpath}`;
}

/** Names a page can't take, because another page's directory has them. */
function reservedSlugs(pkg: Package, entryPoint: EntryPoint): Set<string> {
  const reserved = new Set(["index"]);
  if (entryPoint.subpath !== ".") return reserved;
  for (const other of pkg.entryPoints) {
    if (other.subpath !== ".") {
      reserved.add(other.subpath.slice(2).split("/")[0]!.toLowerCase());
    }
  }
  return reserved;
}

/**
 * Gives each page a file name. Names that differ only in case (`Interval`, the
 * type, and `interval`, the function) can't share a directory on
 * case-insensitive file systems, so those get their kind added.
 */
function assignSlugs(
  occurrences: Occurrence[],
  reserved: Set<string>,
): string[] {
  const counts = new Map<string, number>();
  for (const { name } of occurrences) {
    counts.set(name.toLowerCase(), (counts.get(name.toLowerCase()) ?? 0) + 1);
  }
  const taken = new Set<string>();
  return occurrences.map(({ name, reflection }) => {
    const lower = name.toLowerCase();
    let slug =
      counts.get(lower)! > 1 || reserved.has(lower)
        ? `${name}-${kindName(reflection).singular.toLowerCase().replace(/ /g, "-")}`
        : name;
    for (let i = 2; taken.has(slug.toLowerCase()); i++) slug = `${slug}-${i}`;
    taken.add(slug.toLowerCase());
    return slug;
  });
}

/** The id Vocs gives a heading whose text is `text`. */
export function anchor(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}
