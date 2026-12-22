# Semantic styles are attributes plugins set from the parse

- **Status:** Accepted
- **Date:** 2026-11-25

How math should look depends on what it means: `sin` is upright but `x` is italic, a descriptive subscript is upright but an index isn't, and an app may want a function's parameters in colors. Only the parse knows any of that, and the parse is of structs, not beads.

A plugin now gives **semantic styles**: `semanticStyles: (view) => SemanticStyle[]`, a pure function of the same view its overlays get (ADR 0032), run again after every draw. Each style is `{ at, attributes }`. `at` is a node from the parse, or one of its bead groups (`own`, `brackets`), and the input works out which beads that is. The input sets each attribute on those beads' elements as `data-math-<name>`, with no value for `true`, and CSS does the rest:

```ts
semanticStyles: ({ parsed }) =>
  parsed.nodes("constant").map((n) => ({ at: n, attributes: { upright: true } })),
```

- **Overlays and semantic styles share an anchor.** Both take the same `at`: a node, a bead or a strand range, always one run of beads. Only semantic styles also take a bead group, whose beads can have gaps between them, since an overlay is one box.
- **Stylers say what beads are, never how they look.** There's no color or font in a styler's output. A styler's options choose what gets tagged, and CSS, including the app's own, chooses every look. So an app can recolor at runtime with CSS alone, without re-parsing.
- **Attribute names are shared vocabulary**, not namespaced by plugin. Any stylesheet can restyle what any styler tagged, and a later plugin's value wins on a bead (ADR 0030).
- **Letters are italic by default.** A char bead holding a letter is italic in the base CSS, and the built-in styler sets function names, constants such as `π`, and descriptive subscripts upright. An input with no grammar, or contents that don't parse, still looks like math, and fewer glyphs change while the user types. This decides the italics that ADR 0033 left for character typography.

## Considered options

- **A separate `stylers` option beside `plugins`**: rejected because plugins already give ordering, presets, turning things off, and a stylesheet per feature.
- **Stylers that output colors** (`functionColors({ f: "red" })`): rejected because every color change would re-run the plugins, and a theme couldn't restyle another plugin's choices.
- **Classes instead of attributes**: rejected because attributes carry values, such as a parameter's index or a function's name, without making up a class for each.
- **Upright letters by default, with a styler setting variables italic**: rejected because every letter would flip upright whenever the parse failed mid-typing.
- **Keeping a bead's last styles while the parse fails**: rejected because it needs bead identity across edits. Styles come only from what parses now, so a parameter's color can drop while its definition is half-typed. That flicker is for the parser's error recovery to fix, not the styling.

## Consequences

- Stylers read meaning through strands' located nodes (`parsed.nodes()`, `own`, `brackets`, `boundBy()`), and bound variables through structs' `binderOf`. A new kind of binding, such as a function definition, is taught to structs, not to a styler.
- A styler can't change how a bead is laid out, so a semantic style must not change spacing. Multi-letter symbols stay italic, set snug as one word, since setting `cost` upright would make it look like a function name.

## Amendment (2026-11-27): `binderOf` is internal to structs

`binderOf`, `outsideOf` and the `Binder` type are no longer exported from structs. Nothing outside structs called them: stylers and strands read bound variables through `bindingAt` and `freeSymbols`, which use `binderOf` inside. Teaching structs a new kind of binding still happens in `binderOf`, and every reader of bindings picks it up from there.

## Amendment (2026-12-05): the `spacing` plugin's styles change spacing

The `spacing` plugin's styler tags a sign or an operation (`operator`) and the start of a function's argument (`argument-start`), and its stylesheet spaces them (ADR 0036). Those are the only semantic styles that change spacing, and they never move what's already typed. Every other semantic style still leaves spacing alone.

## Amendment (2026-12-22): a math font draws its own italics

Math fonts have no italic style: their italics are separate characters, such as `𝑓` (U+1D453), so `font-style: italic` only slanted the upright letters, and `f` had no descender. A font stylesheet now sets `--bamboo-letter-transform: math-auto`, which draws an italic letter as its math italic while the page's text stays `f`, and gives the font's italics an italic `@font-face` of their own, so they aren't slanted again. The stylesheet alone does it, as ADR 0033 asks.

- **A font without distinct italics keeps the slant.** Euler Math's math italics are its upright letters again, so it's left as it was.
- **So does a browser without `math-auto`**, such as WebKit when this was written, and a letter with no math italic, such as `é`.
- **An upright letter can be a different width from its italic**, so with these fonts typing `sin` can move its letters slightly once it's a name. That's accepted for the fonts' real letters; without a math font, a slant still moves nothing.

**Drawing the math italic characters themselves** was rejected: it would work in every browser, but the beads' drawing would have to know the font.
