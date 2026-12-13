# Generated reference pages, and marked AI-written doc comments

- **Status:** Accepted
- **Amends:** ADR 0001: docs content is human-written
- **Partly superseded by:** ADR 0003: the reference may be AI-written (the prefix, the notices and the planned CI check are dropped)
- **Date:** 2026-11-27

## Context

The docs need a reference page for every public export of every package. Writing those pages by hand would duplicate what the code's doc comments already say, and they would drift from the code. Most exports don't have a doc comment yet, and writing them all by hand will take a while.

## Decision

The reference pages under `/reference` are generated from the packages' source code and doc comments. They are not documentation content in the sense of ADR 0001, so agents may build and change the generator, its templates and its build setup.

Agents may write and edit doc comments in the packages' source. A doc comment an agent writes, or edits in any way, must start with `AI-GENERATED DESCRIPTION:`. The prefix stays until a human rewrites the comment in their own words and removes it. A comment keeps its prefix when a human later edits only part of it.

For now, marked comments may appear in the published reference. The reference shows them with a notice that an AI wrote the description. Later, CI will fail when any doc comment starts with the prefix, so every description in the published reference is written by a human.

ADR 0001 still applies to everything else in `apps/docs`: the overview pages are written by a human.

## Consequences

- Every public export gets a reference page that stays in step with the code, because changing the source regenerates it.
- Readers can tell which descriptions a human hasn't written yet, and so can whoever rewrites them: searching for the prefix lists the remaining work.
- Until the CI check lands, the published reference contains AI-written text. That's accepted as a short-term trade for having a complete reference.
