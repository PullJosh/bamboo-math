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
// from are made with the package's public exports only, as a plugin author's
// own would be: there are no private hooks. The plain built-in bead types are
// checked the same way in the beads package.

const sources = import.meta.glob(
  ["./plugins/**/*.ts", "./presets/*.ts", "!./**/*.test.ts"],
  { query: "?raw", import: "default", eager: true },
);

/** The values a module imports from the package's own modules, by name. */
function importedValues(source: string): string[] {
  const imports = source.matchAll(
    /^import (type )?\{([^}]*)\} from "\.{1,2}\/[^"]*";/gm,
  );
  return [...imports]
    .filter(([, typeOnly]) => !typeOnly)
    .flatMap(([, , names]) => names!.split(","))
    .map((name) => name.trim())
    .filter((name) => name && !name.startsWith("type "));
}

describe("built-ins use only the package's exports", () => {
  test.each([
    "./plugins/fractions/index.ts",
    "./presets/defaults.ts",
    "./plugins/editing/move.ts",
  ])("%s is checked", (file) => {
    expect(Object.keys(sources)).toContain(file);
  });

  test.each(Object.entries(sources))("%s", (_file, source) => {
    const missing = importedValues(source).filter((name) => !(name in api));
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
});
