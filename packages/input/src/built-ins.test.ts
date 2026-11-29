import { describe, expect, test } from "vitest";
import * as strands from "@math-libraries/strands";
import * as api from "./index.js";

declare global {
  interface ImportMeta {
    glob(
      patterns: string[],
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, string>;
  }
}

// The built-in plugins, the presets and the key handlers they're assembled
// from reach the core only through the package's public exports, as a plugin
// author's own would (root ADR 0004): there are no private hooks. They may
// import each other's private pieces, and the core's private building blocks
// below, which are plain code an author could copy (#221). The plain built-in
// bead types are checked the same way in the beads package.

/** The core's private helpers that pass the copy test: made only of public exports. */
const copyable = new Set([
  "bigOperator",
  "underOver",
  "limitSlots",
  "rangeAnchorOf",
  "bracketPairs",
  "nestingDepth",
  "ordinal",
  "chunkBoundary",
  "presentSlots",
  "inSameItem",
  "barShape",
  "markCharacters",
]);

/**
 * Helpers that were public until #222 made them private: the screen-reader
 * plugin's review commands, the clipboard's contents, ranges and the
 * preference values. Built-ins still use them; they aren't app calls yet.
 */
const madePrivate = new Set([
  "readAll",
  "readCurrentSlot",
  "readSelection",
  "whereAmI",
  "preferenceValues",
  "clipboardOf",
  "rangeOf",
]);

const sources = import.meta.glob(
  ["./plugins/**/*.ts", "./presets/*.ts", "!./**/*.test.ts"],
  { query: "?raw", import: "default", eager: true },
);

/** Whether a module, by its path from here, is a built-in plugin or preset. */
const isBuiltIn = (path: string) => /^\.\/(plugins|presets)\//.test(path);

/**
 * Whether a module, by its path from here, holds private copies of strands'
 * helpers: plain code over strands' public data that passes the copy test.
 */
const isCopyable = (path: string) => path === "./strand-helpers.js";

/**
 * The values a module, at `file`, imports from the package's own modules
 * other than the built-ins, by name.
 */
function importedCoreValues(file: string, source: string): string[] {
  const imports = source.matchAll(
    /^import (type )?\{([^}]*)\} from "(\.{1,2}\/[^"]*)";/gm,
  );
  return [...imports]
    .filter(([, typeOnly]) => !typeOnly)
    .filter(([, , , from]) => {
      const path = fromHere(file, from!);
      return !isBuiltIn(path) && !isCopyable(path);
    })
    .flatMap(([, , names]) => names!.split(","))
    .map((name) => name.trim())
    .filter((name) => name && !name.startsWith("type "));
}

/** The path from here of the module `from` imported by the one at `file`. */
function fromHere(file: string, from: string): string {
  const base = new URL(file, "file:///src/");
  return "." + new URL(from, base).pathname.slice("/src".length);
}

describe("built-ins reach the core only through the package's exports", () => {
  test.each([
    "./plugins/fractions/index.ts",
    "./presets/defaults.ts",
    "./plugins/editing/move.ts",
  ])("%s is checked", (file) => {
    expect(Object.keys(sources)).toContain(file);
  });

  test.each([
    [
      "./plugins/typing/index.ts",
      "./key-handlers.js",
      "./plugins/typing/key-handlers.js",
    ],
    [
      "./plugins/matrices/index.ts",
      "../editing/slot-arrays.js",
      "./plugins/editing/slot-arrays.js",
    ],
    ["./presets/defaults.ts", "../plugin.js", "./plugin.js"],
  ])("%s imports %s from %s", (file, from, path) => {
    expect(fromHere(file, from)).toBe(path);
  });

  test.each(Object.entries(sources))("%s", (file, source) => {
    const missing = importedCoreValues(file, source).filter(
      (name) => !(name in api) && !copyable.has(name) && !madePrivate.has(name),
    );
    expect(missing).toEqual([]);
  });
});

describe("the core entry point, which a server imports, never imports /dom", () => {
  const core = import.meta.glob(
    ["./**/*.ts", "!./**/*.test.ts", "!./dom/**", "!./fixtures/**"],
    { query: "?raw", import: "default", eager: true },
  );

  test.each(Object.entries(core))("%s", (_file, source) => {
    expect(source).not.toMatch(/from "(\.\.?\/)+dom\//);
  });
});

describe("the entry point", () => {
  // ADR 0004: no re-exports. An app that uses strands imports from strands.
  test("exports nothing from strands", () => {
    expect(Object.keys(api).filter((name) => name in strands)).toEqual([]);
  });

  // #221: the copyable building blocks are private, so an author copies them.
  test.each([...copyable])("keeps %s private", (name) => {
    expect(api).not.toHaveProperty(name);
  });
});
