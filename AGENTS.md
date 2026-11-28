# Turborepo

Before changing `turbo.json` or turbo commands, read the docs bundled with the installed version: `docs/README.md` in the package `node -p "require.resolve('turbo/package.json')"` resolves to. They may differ from what you know.

# Formatting

All files are formatted with Prettier using the root `.prettierrc.json`. After editing files, run `pnpm exec prettier --write <files>` (or `pnpm format` for the whole repo). `pnpm format:check` and `pnpm lint` must pass.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: a root `CONTEXT-MAP.md` points to one `CONTEXT.md` per workspace package (`packages/*`, `apps/*`). See `docs/agents/domain.md`.

### Math computation packages

`structs`, `compute`, and `check` hold math computation, and the parselets in `strands` build structs. Structs are an experiment: designs may change, and agents must log their experiences with them. Read `docs/agents/math-packages.md` before working in any of them.

### Math fonts

Adding or updating a font shipped in `@math-libraries/input` follows the licensing checklist in `packages/input/docs/adding-a-font.md`.

### Example apps

The apps in `apps/examples` are UI only: the math comes from the packages, and a missing math capability is reported back instead of written in the app. The playgrounds (canvas, pipeline) must be faithful to the packages' real APIs: no invented helpers, names or reshaped values. Read `apps/examples/AGENTS.md` before working there.

## Documentation content

Agents must not edit the documentation content in `apps/docs`. It must be written by a human. If a change you make means the docs should be updated, tell the user what should change and why. See `apps/docs/docs/adr/0001-docs-content-is-human-written.md`.

The reference pages under `/reference` are generated from the packages' doc comments by `apps/docs/scripts/reference`, and agents may work on that generator. Agents may write and edit doc comments, but any doc comment an agent writes or edits must start with `AI-GENERATED DESCRIPTION:`, for example `/** AI-GENERATED DESCRIPTION: Parses … */`. Keep the prefix on a comment that already has it. Only a human removes it, after rewriting the comment. See `apps/docs/docs/adr/0002-generated-reference-and-marked-ai-doc-comments.md`.
