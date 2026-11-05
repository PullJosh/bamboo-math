# `createInput` falls back to the default readers

- **Status:** Superseded by ADR 0029
- **Date:** 2026-11-03

`createInput` can be called with no options at all: `createInput("#math")` makes a working input. Bead readers left out are `defaultReaders` and run readers left out are `defaultRunReaders`, each on its own, as ADR 0023 already did for the config and renderers. This partly supersedes ADR 0016, for `createInput` only: setting `readers` or `runReaders` on a mounted input and passing `reading` in an `InputContext` still name them explicitly.

ADR 0016 required them so that a forgotten bead reader would fail loudly. It still does: a config with a bead type that `defaultReaders` doesn't cover throws, naming the bead type, just as a missing bead renderer does. What was lost is only the case where every bead type is a built-in, and there the built-in readers are what the input author wants.

## Consequences

- The simplest input is one call with no options, so a page can show a working math input before its author has learned about readers.
- Run readers left out are the built-ins, not `[]`. An input author who wants none passes `[]`.
- The framework adapters still require `config`, `renderers`, `readers` and `runReaders` as props.
