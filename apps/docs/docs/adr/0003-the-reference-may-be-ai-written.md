# The reference may be AI-written

- **Status:** Accepted
- **Supersedes:** ADR 0002's marking of AI-written doc comments
- **Amends:** ADR 0001: docs content is human-written
- **Date:** 2026-12-12

## Context

ADR 0002 let agents write doc comments for the generated reference, but only as a stopgap. Each such comment started with `AI-GENERATED DESCRIPTION:`, and the reference showed it with a notice. A CI check was planned to reject the prefix, so every description would end up written by a person.

The reference has since grown beyond doc comments. Each math package's examples (`packages/structs/examples.md`, `packages/compute/examples.md`) become a page under `/reference`, and agents write and maintain them as the code changes, the way they keep doc comments in step. Having a person rewrite the whole reference doesn't fit how it's kept current: it changes with every change to the packages.

## Decision

Everything under `/reference` may be written by agents, now and later. That covers the doc comments the pages are generated from and the packages' `examples.md` files.

- Doc comments no longer carry the `AI-GENERATED DESCRIPTION:` prefix, and the reference no longer shows AI-written notices or badges. The existing prefixes are removed.
- The CI check ADR 0002 planned is dropped.
- ADR 0001 still applies to the overview docs: every page outside `/reference` is written by a person, and agents only flag what should change there.

## Consequences

- The reference stays complete and in step with the code without waiting on a person.
- Readers can no longer tell from a reference page whether a person wrote it. The overview docs are where the people behind these libraries speak in their own voice.
- Searching for the prefix no longer lists comments waiting for a person to rewrite them. A person who wants to rewrite a description just edits it.
