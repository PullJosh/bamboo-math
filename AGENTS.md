<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# Formatting

All files are formatted with Prettier using the root `.prettierrc.json`. After editing files, run `pnpm exec prettier --write <files>` (or `pnpm format` for the whole repo). `pnpm format:check` must pass.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: a root `CONTEXT-MAP.md` points to one `CONTEXT.md` per workspace package (`packages/*`, `apps/*`). See `docs/agents/domain.md`.

### Math computation packages

`structs`, `compute`, and `check` hold math computation. Structs are an experiment: designs may change, and agents must log their experiences with them. Read `docs/agents/math-packages.md` before working in any of them.

## Documentation content

Agents must not edit the documentation content in `apps/docs`. It must be written by a human. If a change you make means the docs should be updated, tell the user what should change and why. See `apps/docs/docs/adr/0001-docs-content-is-human-written.md`.
