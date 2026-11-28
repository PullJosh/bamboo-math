import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The outside-in test imports the package by its own name (root ADR 0004).
// This points that name at the source, so the test needs no build first.
export default defineConfig({
  resolve: {
    alias: {
      "@math-libraries/parse": fileURLToPath(
        new URL("./src/index.ts", import.meta.url),
      ),
    },
  },
});
