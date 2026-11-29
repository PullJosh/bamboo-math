import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The outside-in tests import the package by its own name (root ADR 0004).
// This points that name at the source, so the tests need no build first.
export default defineConfig({
  resolve: {
    alias: {
      "@math-libraries/strands": fileURLToPath(
        new URL("./src/index.ts", import.meta.url),
      ),
    },
  },
});
