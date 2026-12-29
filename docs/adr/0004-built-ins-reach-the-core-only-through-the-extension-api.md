# Built-ins reach the core only through the extension API

- **Status:** Accepted
- **Date:** 2026-11-28
- **Amends:** input ADR 0011's "remove a built-in by reference, so every built-in key handler is exported"
- **Amended:** 2026-11-28, the examples in the opening and the Rules no longer name a factoring method as an extension, compute's default factoring methods or parse-latex's parselets as units, or `defaultFactoringMethods` as a default set, because #224 made factoring methods private and #219 made parse-latex's parselets private, so those units no longer exist
- **Amended:** 2026-12-29, LaTeX has an extension point again: its constructs are public format pieces, made with `defineLatexPiece` (ADR 0006)
- **Amended:** 2026-11-29, types in inferred exports stay on the entry (see the amendment below)

The packages are meant to be extended: someone with an idea the packages didn't foresee should be able to build it as a plugin, a parselet or a grammar piece. To keep the extension points strong enough for that, the coding standards used to say that built-ins are made from "the same exports an app would use". That was read as an export rule: every helper a built-in imported became public, and so did every built-in piece, so that each could be removed or reused by reference. The surface grew to hundreds of exports, most of which extend nothing (`docs/api-notes/2026-11-28-doc-comment-pass.md`, "Too much is public").

We keep the goal and change the rule from **what a built-in may import** to **what a built-in may do**: a built-in reaches the core only through the **extension API**, the same one a third-party author gets. It may use private helpers of its own, as long as they are plain code an author could write for themselves.

## Rules

- **The copy test.** Copy a built-in's source into an app and replace each private import with your own code. If that can't be done, because the import reads hidden state, uses a private hook, or depends on a value the core doesn't publish, the extension API is missing something. Extend the API; don't export the helper. Binding powers pass as extension API (a third-party parselet can't cooperate with the built-in ones without them); a helper that compares two positions does not.
- **What's public:** each extension point's extension API (its signature, the types an author writes, the values extensions cooperate through), the calls apps make, and built-ins as **units**.
- **A built-in is public as a unit, never as its pieces.** The unit is a named bundle: an input plugin, an input preset, a strands grammar piece. Its pieces are private and reached through the unit's options. Each package names its units.
- **Every public built-in is a factory with optional options**, even one with no options yet, so gaining an option later breaks nothing. Called with no options it is the default; with options it is configured. There are no `defaultX` / `defineX` pairs.
- **Names:** `define…` makes a new kind of thing (`definePlugin`, `definePreset`, `defineGrammarPiece`, `defineBead`) and is extension API. `default…` names only the whole default set (`defaults`, `defaultGrammar`).
- **A package entry exports a type only if an author would write its name.** Plumbing types that only appear inside inferred signatures stay exported from their own file and out of the entry.
- **No internal subpaths.** A built-in in one package that needs something from another uses that package's extension API, or keeps its own copy. There is no sibling-only `/internal` entry.
- **No re-exports.** Each export lives in exactly one package. A package doesn't re-export another's API (input no longer re-exports strands); an app that uses strands imports from strands and depends on it.
- **A subpath is public surface.** One exists for a different environment or audience (`./dom`, a stylesheet), never to tuck exports away; moving exports to a subpath doesn't shrink the surface.
- **Test data is never exported.** There are no `fixtures` entry points. What apps took from them becomes a real feature or stays in the tests.
- **Each extension point has an outside-in test**: a non-trivial extension built by importing only from the package's entry point, never a sibling module. If it can't be written, the extension API is missing something.

## Considered options

- **Keep the export rule**: rejected; it bought strong extension points with an unreadable surface, and it made helpers public that no extension needs.
- **A `/compose` or `/advanced` subpath for composition machinery**: rejected; it tidies the main entry without making anything less public, and gives authors a second place to look.
- **Re-exporting a dependency's API, wholly or curated**: rejected; it gives one thing two import paths and lists it twice in the reference, for the convenience of skipping one dependency.
- **Sibling-only `/internal` entries**: rejected; a back door the packages share is still a back door third-party authors can see and can't rely on.
- **Every built-in piece public (status quo)**: rejected; it serves removing one key handler by reference at the cost of ~40 exports. The unit's options serve removal, and the copy test serves reuse of a part.
- **Only the whole default set public**: rejected; building your own preset from built-in features should take imports, not copying.
- **Public `defineX` factories with the unit taking the configured piece**: rejected in favour of the unit's options taking the piece's options; a piece gets a public factory only if it's really used outside its unit.

## Consequences

- Removing part of a built-in goes through its unit's options (`fractions({ slashKey: false })`), so each unit's options are designed and kept up, and each package ticket decides them.
- Without imports to force it, the extension API stays strong only through review (the copy test) and the outside-in tests.
- Every package loses exports, and examples that imported pieces or fixtures change with them.

## Amendment (2026-11-29): types in inferred exports stay on the entry

A type that appears in the inferred type of something authors export (a bead type, a grammar piece, a plugin, a preset …) must be on the package's entry, even if no author writes its name. A package that exports such a thing emits declarations for it, and declaration emit can only name a type through a path the package's `exports` map allows; a type in a file the map hides fails with TS2883 ("the inferred type … cannot be named"), in our own packages and in a third-party author's. "Exported from its own file and out of the entry" applies only to types that never surface in such an inferred type. Strands keeps its layout node types (`SlotNode`, `RowNode`, `ColNode`, `RowArrayNode`, `ColArrayNode`, `GridNode`) and `GrammarPieceFactory` on its entry for this reason (#232). A package's own tests can't catch a miss when they resolve the package's name to its source, so check it by building a dependent package.

For the same reason strands also keeps `ArrayTemplate`, `PresetOptions`, `BracketParseletOptions` and `NameParseletOptions` on its entry, and input keeps `BeadDefinition`, `PluginFactory`, `AnyPluginFactory`, `PresetOptions` and the options types of its configurable plugins (`TypingOptions`, `FractionsOptions`, `ScreenReaderOptions`, `UprightNamesOptions`, `MatrixResizingOptions`). The dependent package is `apps/declaration-check`: a private workspace package that exports a bead type of each layout, a parselet, a grammar piece and preset, a bead, a plugin, a preset and every built-in unit, reading the packages from their `dist`, and its `typecheck` (part of `pnpm typecheck`) reports TS2883 for any type an entry is missing.
