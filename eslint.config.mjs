import { defineConfig } from "eslint/config";
import perfectionist from "eslint-plugin-perfectionist";
import tseslint from "typescript-eslint";

// Mechanical rules live here, so commits and CI catch them. Judgement calls
// for review are in CODING_STANDARDS.md.
export default defineConfig(
  {
    ignores: [
      "**/node_modules/",
      "**/dist/",
      "**/build/",
      "**/coverage/",
      "**/.svelte-kit/",
      "**/.vocs/",
      "**/.astro/",
      "**/.turbo/",
      "**/static/",
      ".claude/worktrees/",
    ],
  },
  {
    files: ["**/*.{js,mjs,cjs,ts,mts,cts,tsx}"],
    extends: [tseslint.configs.recommended],
    plugins: { perfectionist },
    rules: {
      "@typescript-eslint/no-shadow": ["error", { hoist: "never" }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
        },
      ],
      "perfectionist/sort-named-exports": [
        "error",
        { groups: ["value-export", "type-export"] },
      ],
    },
  },
);
