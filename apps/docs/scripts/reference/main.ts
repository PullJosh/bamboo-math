// Generates the API reference from the packages' source and doc comments.
//
//   node scripts/reference/main.ts          generate once
//   node scripts/reference/main.ts --watch  generate, then again on each change
//
// It writes the pages to src/pages/reference/, the sidebar to
// src/reference-sidebar.gen.json, the page of every export, which the docs'
// code blocks link to, to src/reference-links.gen.json, and how the exports
// use each other, which the Connections page draws, to
// src/reference-connections.gen.json. All are generated, so git ignores them.

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  watch,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { type ExtractedPackage, extractPackage } from "./extract.ts";
import { buildSite } from "./model.ts";
import { findPackages, type Package } from "./packages.ts";
import { connectionsFile, exportLinks, renderSite } from "./pages.ts";
import { buildSidebar } from "./sidebar.ts";

const docsRoot = path.resolve(import.meta.dirname, "../..");
const pagesDir = path.join(docsRoot, "src/pages");
const outputDir = path.join(pagesDir, "reference");
const sidebarFile = path.join(docsRoot, "src/reference-sidebar.gen.json");
const linksFile = path.join(docsRoot, "src/reference-links.gen.json");
const connectionsJson = path.join(
  docsRoot,
  "src/reference-connections.gen.json",
);

const extracted = new Map<string, ExtractedPackage>();

async function generate(changed: Package[]) {
  const started = performance.now();
  for (const pkg of changed) extracted.set(pkg.name, await extractPackage(pkg));
  const packages = [...extracted.values()].sort((a, b) =>
    a.pkg.name.localeCompare(b.pkg.name),
  );
  const site = buildSite(packages);
  const pages = await renderSite(site);
  const written = writeOutputs(
    new Map([
      ...pages.map((page): [string, string] => [
        path.join(pagesDir, page.file),
        page.content,
      ]),
      [sidebarFile, `${JSON.stringify(buildSidebar(site), null, 2)}\n`],
      [linksFile, `${JSON.stringify(exportLinks(site), null, 2)}\n`],
      [connectionsJson, `${JSON.stringify(await connectionsFile(site))}\n`],
    ]),
  );
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  console.log(
    `Reference: ${pages.length} pages, ${written} changed, in ${seconds}s.`,
  );
}

/**
 * Writes only the files whose content changed, so the dev server reloads only
 * the pages that did, and removes pages for exports that are gone.
 */
function writeOutputs(files: Map<string, string>): number {
  let written = 0;
  for (const [file, content] of files) {
    if (existsSync(file) && readFileSync(file, "utf8") === content) continue;
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
    written++;
  }
  if (existsSync(outputDir)) {
    for (const entry of readdirSync(outputDir, { recursive: true })) {
      const file = path.join(outputDir, String(entry));
      if (file.endsWith(".mdx") && !files.has(file)) {
        rmSync(file);
        written++;
      }
    }
    removeEmptyDirectories(outputDir);
  }
  return written;
}

function removeEmptyDirectories(dir: string) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) removeEmptyDirectories(path.join(dir, entry.name));
  }
  if (dir !== outputDir && readdirSync(dir).length === 0)
    rmSync(dir, { recursive: true });
}

/**
 * Regenerates the reference when a package's source changes. Packages that
 * read their built declarations regenerate when their build writes new ones,
 * which the root `dev` task's package watchers do.
 */
function watchPackages(packages: Package[]) {
  const pending = new Set<Package>();
  let running = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function run() {
    if (running) return;
    running = true;
    while (pending.size > 0) {
      const changed = [...pending];
      pending.clear();
      try {
        await generate(changed);
      } catch (error) {
        // Mid-edit source can fail to convert; the next save tries again.
        console.error("Reference: couldn't regenerate.", error);
      }
    }
    running = false;
  }

  for (const pkg of packages) {
    const onChange = (_event: string, file: string | null) => {
      if (file && /(\.test\.|\.map$|\.css$)/.test(file)) return;
      pending.add(pkg);
      clearTimeout(timer);
      timer = setTimeout(run, 50);
    };
    watch(pkg.sourceDir, { recursive: true }, onChange);
    watch(path.join(pkg.root, "package.json"), onChange);
    const examples = path.join(pkg.root, "examples.md");
    if (existsSync(examples)) watch(examples, onChange);
  }
  console.log("Reference: watching the packages for changes.");
}

const packages = findPackages();
await generate(packages);
if (process.argv.includes("--watch")) watchPackages(packages);
