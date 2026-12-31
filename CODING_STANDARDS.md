# Coding standards

Judgement calls for review. Mechanical rules (formatting, shadowed names, export order, unused code) are enforced by Prettier and `eslint.config.mjs`, so they aren't repeated here.

## APIs

- **No back doors into the core.** A built-in (a plugin, a grammar piece, a parselet, a key handler, a reader) reaches the core only through the extension API a third-party author gets, and may use private helpers an author could write for themselves (root ADR 0004). Check it with the copy test: copied into an app with its private imports replaced by your own code, does it still work? If not, extend the extension API rather than exporting the helper. Flag a built-in that reaches past it, and a helper exported only because a built-in uses it.
- **Built-ins are public as units.** Export a built-in as its named unit (a plugin, a preset, a grammar piece), never its pieces; the pieces are reached through the unit's options. Every public built-in is a factory with optional options, called bare for the default: `fractions()`, `fractions({ slashKey: false })`. No `defaultX` / `defineX` pairs. `define…` only makes a new kind of thing (`definePlugin`), and `default…` only names the whole default set (`defaults`, `defaultGrammar`).
- **Export what authors name.** A package entry exports a type only if an author would write its name, or if it appears in the inferred type of something authors export, such as a bead type, grammar piece or plugin: declaration emit can't name a type in a file the `exports` map hides (root ADR 0004, amended). No fixtures, no re-exports of another package's API, no internal subpaths, and no subpath made just to move exports out of the main entry.

- **Exported doc comments are landing pages.** Each one is a page of the reference, read by people who have seen nothing else of Bamboo. Judge it as that reader: after the first paragraph, do they know what it's for and whether they need it, and could they then use it? Flag a comment that only makes sense to someone who knows the codebase, and an accurate sentence tacked onto a page that no longer reads well as a whole. `docs/agents/reference-docs.md` has the approach; it serves that reader and isn't a checklist, so don't flag a clear page for skipping an item.

## Input behaviour

- **Native first.** The math input behaves like a native text field (mouse, focus, selection, keys) wherever it can. A change that departs from native behaviour names the math-specific reason it has to.
- **Pointer targets have a keyboard way too.** A pointer target in an overlay is never the only way to make an edit: whatever a click or drag does can also be done by typing, a key handler or an action, since overlays are hidden from screen readers and take no focus (input ADR 0032). Flag a plugin whose edit only the pointer can make.

## App UI

- **Hover and pressed styles.** Every link and button in an app has both a `:hover` and an `:active` style. That goes for controls that look like buttons, too, such as the options of a segmented control. Plain radio buttons and checkboxes, and their labels, don't need either.

## Tests

- **Tables.** Cases that share a shape are one `test.each` table, with expected values written out by hand, not computed by the code under test.
