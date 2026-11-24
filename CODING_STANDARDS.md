# Coding standards

Judgement calls for review. Mechanical rules (formatting, shadowed names, export order, unused code) are enforced by Prettier and `eslint.config.mjs`, so they aren't repeated here.

## APIs

- **Built-ins use the public API.** A built-in (a compute rule, a parselet, a key handler, a reader) is built from the same exports an app would use, with no private back door. When a built-in needs something the public API can't do, extend the public API. Flag a built-in that reaches past it.
- **Default + define.** A built-in that authors may want to change in part ships as a ready-made default plus a factory for configured ones: `defaultBracketParselet` and `defineBracketParselet({ roundPair })`, `defaultShowHelp` and `defineShowHelp(options)`. Prefer this to a bag of one-off options on the thing that uses it.

## Input behaviour

- **Native first.** The math input behaves like a native text field (mouse, focus, selection, keys) wherever it can. A change that departs from native behaviour names the math-specific reason it has to.
- **Pointer targets have a keyboard way too.** A pointer target in an overlay is never the only way to make an edit: whatever a click or drag does can also be done by typing, a key handler or an action, since overlays are hidden from screen readers and take no focus (input ADR 0032). Flag a plugin whose edit only the pointer can make.

## Tests

- **Tables.** Cases that share a shape are one `test.each` table, with expected values written out by hand, not computed by the code under test.
