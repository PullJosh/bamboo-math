// How the Connections page's arrows are found, over small made-up packages.

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import { findConnections } from "./connections.ts";

const dir = mkdtempSync(path.join(tmpdir(), "connections-"));
after(() => rmSync(dir, { recursive: true }));

const cases: {
  exports: Record<string, string[]>;
  expected: string[];
  files: Record<string, string>;
  name: string;
}[] = [
  {
    name: "a type in a signature, and a function called in the body",
    files: {
      "a.ts": `export interface Options { size: number }
        export function draw(options: Options) { return measure(1); }
        export function measure(n: number): number { return n; }`,
    },
    exports: { a: ["Options", "draw", "measure"] },
    expected: ["draw -type-> Options", "draw -code-> measure"],
  },
  {
    name: "a type only the body names is used in code",
    files: {
      "a.ts": `export interface Box { size: number }
        export function draw(): void { const box: Box = { size: 1 }; void box; }`,
    },
    exports: { a: ["Box", "draw"] },
    expected: ["draw -code-> Box"],
  },
  {
    name: "an inferred return type",
    files: {
      "a.ts": `export interface Box { size: number }
        const box: Box = { size: 1 };
        export function make() { return box; }`,
    },
    exports: { a: ["Box", "make"] },
    expected: ["make -type-> Box"],
  },
  {
    name: "through unexported helpers, by the shortest way",
    files: {
      "a.ts": `export const end = 1;
        const far = () => end;
        const near = () => far();
        export const start = () => near();`,
    },
    exports: { a: ["end", "start"] },
    expected: ["start -private-> end (near, far)"],
  },
  {
    name: "another package's export, imported by its name",
    files: {
      "a.ts": `export type Strand = string[];`,
      "b.ts": `import type { Strand } from "a"; export type Value = Strand;`,
    },
    exports: { a: ["Strand"], b: ["Value"] },
    expected: ["Value -type-> Strand"],
  },
  {
    name: "a Svelte component's script and generics, but not its comment",
    files: {
      "a.ts": `export type List = string[]; export const render = () => "";
        export const shown = 1;`,
      "b.ts": `export { default as View } from "./View.svelte";`,
      "View.svelte": `<!-- <script>import { shown } from "a"; shown;</script> -->
        <script lang="ts" generics="const T extends List = List">
        import { render, type List } from "a";
        const html = render();
        </script>
        {@html html}`,
    },
    exports: { a: ["List", "render", "shown"], b: ["View"] },
    expected: ["View -code-> render", "View -type-> List"],
  },
];

cases.forEach(({ expected, exports, files, name }, i) => {
  test(name, () => {
    const root = path.join(dir, String(i));
    mkdirSync(root);
    for (const [file, text] of Object.entries(files)) {
      writeFileSync(path.join(root, file), text);
    }
    const found = findConnections(
      Object.entries(exports).map(([importPath, names]) => ({
        exports: new Map(names.map((each) => [each, each])),
        file: path.join(root, `${importPath}.ts`),
        importPath,
      })),
    ).map(
      ({ from, kind, to, via }) =>
        `${from} -${kind}-> ${to}${via ? ` (${via.join(", ")})` : ""}`,
    );
    assert.deepEqual(found.sort(), [...expected].sort());
  });
});
