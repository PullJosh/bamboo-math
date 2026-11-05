import { describe, expect, test } from "vitest";
import * as api from "./index.js";

declare global {
  interface ImportMeta {
    glob(
      patterns: string[],
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, string>;
  }
}

// The built-in bead definitions, key handlers and shorthands are made with the
// package's public exports only, as an input author's own would be: there are
// no private hooks. The plain built-in bead types are checked the same way in
// the beads package.

const sources = import.meta.glob(
  [
    "./built-in-beads.ts",
    "./built-in-plugins.ts",
    "./default-shorthands.ts",
    "./key-handlers/*.ts",
    "!./key-handlers/*.test.ts",
    // Only puts the groups of built-in key handlers in order.
    "!./key-handlers/index.ts",
  ],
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
  test("there are built-ins to check", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(5);
  });

  test.each(Object.entries(sources))("%s", (_file, source) => {
    const missing = importedValues(source).filter((name) => !(name in api));
    expect(missing).toEqual([]);
  });
});
