# Turborepo

Before changing `turbo.json` or turbo commands, read the docs bundled with the installed version: `docs/README.md` in the package `node -p "require.resolve('turbo/package.json')"` resolves to. They may differ from what you know.

# Formatting

All files are formatted with Prettier using the root `.prettierrc.json`. After editing files, run `pnpm exec prettier --write <files>` (or `pnpm format` for the whole repo). `pnpm format:check` and `pnpm lint` must pass.

# Tests

Run a package's tests with `pnpm test --filter=<package>`, not `vitest` directly: Turbo remembers what passed, so the check that runs when you finish doesn't run it again. Use `vitest` for one file or test while working on it. The graphing calculator's browser tests are the slowest, at about a minute.

# Changesets

The `@bamboo-math/*` packages release together through Changesets, all at one 0.x version. A change that users of a package would notice ships with a changeset: write `.changeset/<short-name>.md` by hand (`pnpm changeset` is interactive), marked `minor` if it breaks anything and `patch` otherwise, with a line or two written for the package's users.

## Agent skills

### Issue tracker

Issues and specs live in Tangled issues at `tangled.org/pulljosh.com/bamboo-math`, managed with the `tangled` CLI. GitHub is a read-only CI mirror with issues turned off: never use `gh` for issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: a root `CONTEXT-MAP.md` points to one `CONTEXT.md` per workspace package (`packages/*`, `apps/*`). See `docs/agents/domain.md`.

### Math computation packages

`structs`, `compute`, and `check` hold math computation, and the parselets in `strands` build structs. Structs are an experiment: designs may change, and agents must log their experiences with them. Read `docs/agents/math-packages.md` before working in any of them.

### Math fonts

Adding or updating a font shipped in `@bamboo-math/input` follows the licensing checklist in `packages/input/docs/adding-a-font.md`.

### Context menu

The menu in `packages/context-menu` is never the only way to a feature: for the sake of accessibility, anything in it by default must also be achievable without it. It uses only public API. Read `packages/context-menu/AGENTS.md` before working there.

### Example apps

The apps in `apps/examples` are UI only: the math comes from the packages, and a missing math capability is reported back instead of written in the app. The playgrounds (canvas, pipeline) must be faithful to the packages' real APIs: no invented helpers, names or reshaped values. Read `apps/examples/AGENTS.md` before working there.

### Graphing calculator

`apps/graphing-calculator` is a separate app under the same rule: its math comes from the packages. Read `apps/graphing-calculator/AGENTS.md` before working there.

### Hardware calculator

`apps/hardware-calculator` is a handheld calculator in planning, to be written in Rust. It's unpublished but public, so nothing personal goes in it. Read `apps/hardware-calculator/AGENTS.md` before working there.

## Documentation content

Agents must not edit the overview docs in `apps/docs`: every page outside `/reference`. They must be written by a human. If a change you make means they should be updated, tell the user what should change and why. See `apps/docs/docs/adr/0001-docs-content-is-human-written.md`.

The reference under `/reference` may be written by agents. Every exported doc comment and every `examples.md` section is a page there, and often the first thing a person ever reads about Bamboo. Read `docs/agents/reference-docs.md` before you add an export, change what one does, or write or edit an exported doc comment or an `examples.md`: it's how to keep each page readable for someone with no context. `apps/docs/scripts/reference` generates it from the packages' doc comments and from each package's `examples.md` (see `docs/agents/math-packages.md`). Agents may work on that generator, write and edit doc comments, and write and maintain the examples. Doc comments carry no AI marker. See `apps/docs/docs/adr/0003-the-reference-may-be-ai-written.md`.
