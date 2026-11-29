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

// The built-in bead types are made with the package's public exports only, as
// an input author's own would be: there are no private hooks. They may use
// private helpers that pass the copy test (root ADR 0004): plain code an
// author could write for themselves.

/**
 * AI-GENERATED DESCRIPTION: Private helpers the built-ins may use, each plain
 * code an author could copy.
 */
const copyable = new Set(["grouped"]);

const sources = import.meta.glob(["./bead-types.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
});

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
    expect(Object.keys(sources).length).toBeGreaterThan(0);
  });

  test.each(Object.entries(sources))("%s", (_file, source) => {
    const missing = importedValues(source).filter(
      (name) => !(name in api) && !copyable.has(name),
    );
    expect(missing).toEqual([]);
  });
});
