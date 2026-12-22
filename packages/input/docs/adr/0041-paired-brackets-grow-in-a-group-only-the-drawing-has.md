# Paired brackets grow in a group only the drawing has

- **Status:** Accepted
- **Date:** 2026-12-22

Brackets are typed one at a time, as chars in a flat strand, so nothing in the contents says which go together or what's between them. They were drawn as text, so `(½)` had brackets one line tall around a fraction two lines tall. A bracket has to be as tall as what's between it and its partner, and CSS can't size an element by its siblings.

The parse already says which brackets pair up. So whatever draws a strand now wraps each pair, and what's between them, in a **bracket group**: an element laid out as `beside` lays out marks, with each bracket's text replaced by its mark (ADR 0034). The brackets stretch as a matrix's do, a math font draws them, and nothing is measured. The contents stay flat: typing, navigation, selections, paths and copying never see a group.

- **After the beads are drawn.** The input takes every group out, draws its strands flat as before, and groups them again, so the drawer still reuses beads' elements by index, and a bead keeps its element as a pair opens and closes. The caret goes in the group between its brackets, and beside the group outside them.
- **Static math does the same** to the HTML it writes, from the same list of groups (`bracket-groups.ts`), so it matches the input with no JavaScript on the page.
- **Only around something tall.** A pair grows around any bead but a char, or scripts holding only chars. So `(x²+1)` keeps the text brackets `(x+1)` has, and most brackets are still the font's own.
- **Only when paired.** `(½` has a small bracket until `)` is typed. An input with no grammar never grows brackets.
- **It's the input's own, not a plugin's.** It changes how a strand is drawn, which no extension point does, as the highlight and the caret aren't a plugin's either.

## Considered options

- **Typing brackets in pairs, as one bead with a slot**, as MathQuill does: rejected because brackets should be typed, deleted and left unmatched independently, as in a text field, and intervals such as `[0, 1)` mix them.
- **Measuring what's between the brackets, as the highlight is measured** (ADR 0026): rejected because static math has no JavaScript to measure with, and the brackets would have to be measured again whenever a font loads or a size changes.
- **CSS anchor positioning**, placing each bracket against the beads between them: rejected because an anchored element takes no room, so a bracket couldn't widen as it grows, and older browsers lack it.
- **A semantic style on the brackets** (ADR 0035): rejected because an attribute can't say how tall to be.

## Consequences

- A strand's beads aren't always its element's direct children. CSS and tests that need a strand's own beads look for the nearest `[data-slot]` or `[data-root]` instead.
- Text just inside a group is `:first-child` of the group's body, which spacing.css already reads as after an opening bracket.
- Scripts after a grown pair, as in `(½)²`, sit where they do after any base, since a subsup can't see how tall the bead before it is.
- The marks are the input's thin shapes without a math font, so a grown bracket is lighter than the text's own.
