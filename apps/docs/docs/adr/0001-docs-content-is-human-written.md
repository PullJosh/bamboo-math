# Docs content is human-written

- **Status:** Accepted
- **Amended by:** ADR 0002: generated reference pages, and marked AI-written doc comments; ADR 0003: the reference may be AI-written
- **Date:** 2026-10-02

## Context

The documentation in `apps/docs` is how the people behind these libraries talk to the people who use them. Text an agent drafts tends to sound like an agent wrote it, and it often hasn't had the care that good human-to-human writing needs.

## Decision

Agents may not edit the substantive content of `apps/docs`. All of its documentation content must be written by a human.

If an agent thinks the docs should change (for example, because a code change makes a page wrong or incomplete), it must tell the human user what should change and why, and leave the writing to them.

Agents may still change the parts of the package that are not documentation content, such as build configuration, dependencies, components, and styling. They may also make mechanical changes that don't affect the wording, such as running Prettier.

## Consequences

- The docs stay in a human voice, and each page has been written with care by a person.
- Doc updates depend on a human, so they may lag behind code changes. Agents reduce that lag by flagging needed updates clearly.
