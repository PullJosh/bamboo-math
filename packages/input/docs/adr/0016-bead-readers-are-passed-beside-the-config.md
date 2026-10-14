# Bead readers are passed beside the config, and script levels are declared

- **Status:** Accepted
- **Date:** 2026-10-13

How a bead is read, in speech and in braille, is defined by a bead reader: a record keyed by bead type name, passed to the input beside the bead renderers rather than on the bead type or in the config. Every bead type, char included, has one, and the input throws if one is missing. Only its names are required: the bead's spoken name, each slot's full name and optional short name, and a name for each slot array's items. Its speech, Nemeth and UEB functions are optional and fall back to generic forms built from those names and reading order. Each function takes the bead and a context (verbosity and ancestors) and returns plain data, words or braille cells with slot markers, as a bead renderer does (ADR 0012), so every cell has a bead that owns it. Rules that span a run of beads, such as digit runs read as numbers, known names like "sine", and braille numeric indicators, belong to run readers: a list beside the bead readers, with the built-ins exported as `defaultRunReaders` and spread in explicitly (ADR 0010).

A slot marker can declare the script level its slot is read at, such as superscript. The input then says the level words itself, "Superscript", "Super Superscript", the restatement after a nested script and "Baseline", and writes Nemeth's level and baseline indicators. These depend on what's around the bead and what follows it, which a bead reader can't see. Each output declares levels separately: integral limits are scripts in speech, while sum limits are read with Underscript and Overscript.

Reading lives in the core package, not `/dom`. Announcements, simulated screen reader tests and copying as speech all use the same functions. MathSpeak, Nemeth and UEB need no parsed meaning. When a natural speech style needs it, parse results reach bead readers as an optional field on the context, the same way syntax highlighting gets them.

## Considered options

- **Speech and braille fields on the bead type**: rejected for the same reasons as a `render` field (ADR 0012). Changing a built-in's words would mean redefining the bead type, and translating would mean every bead type carrying every language. Passing a different record does both.
- **One module per speech style or braille code**, each with rules for every bead type it knows: rejected because a third-party bead type would need a rule added to each module. With bead readers, it ships as a bead type, a bead renderer and a bead reader.
- **Declarative templates of words around slots**: rejected because they can't express nesting ("StartStartFraction") or readings that look at a slot's contents ("one half", "x squared"). A helper can still build simple bead readers from a template.
- **Bead readers handling script levels themselves**, given the next bead and the level path: rejected because every bead reader with scripts would reimplement the same logic, and the baseline indicator would need an owner of its own.
- **Everything optional, with names guessed from slot identifiers**: rejected because identifiers like "sup" are never fit to read aloud, and a forgotten bead reader should fail loudly, like a missing bead renderer.

## Consequences

- Every input names its bead readers and run readers, even when it uses only the built-ins.
- The generic braille form for a bead reader with no braille functions has no standard behind it. Its cells are chosen with the other braille conventions, and are provisional.
- Run readers' cells, such as a numeric indicator, need an owner for braille routing, chosen with the braille display design.
