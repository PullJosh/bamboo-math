# Paired brackets grow in a group only the drawing has

- **Status:** Accepted
- **Date:** 2026-12-22

Brackets are typed one at a time, as chars in a flat strand, so nothing in the contents says which go together or what's between them. They were drawn as text, so `(½)` had brackets one line tall around a fraction two lines tall. A bracket has to be as tall as what's between it and its partner, and CSS can't size an element by its siblings.

The parse says which brackets pair up (parse ADR 0004). So whatever draws a strand now wraps each pair, and what's between them, in a **bracket group**: an element laid out as `beside` lays out marks, with each bracket drawn as a mark. The mark is the bracket's own character, in the text's own font, stretched with CSS, and nothing is measured. A math font draws it as it draws any mark (ADR 0033) once it's taller than a line of text. The contents stay flat: typing, navigation, selections, paths and copying never see a group.

- **After the beads are drawn.** The input takes every group out, draws its strands flat as before, and groups them again, so the drawer still reuses beads' elements by index, and a bead keeps its element as a pair opens and closes. The caret goes in the group between its brackets, and beside the group outside them.
- **Static math does the same** to the HTML it writes, from the same list of groups (`bracket-groups.ts`), so it matches the input with no JavaScript on the page.
- **One kind of bracket, at any height.** Around one line of text the character isn't stretched, so it's exactly the font's, whatever the font. Scripts reaching a little past their line don't stretch it, as TeX lets a delimiter fall short, and past that it grows smoothly. No code asks how tall a bead is.
- **Straight brackets are pulled apart, not scaled.** `[`, `|` and their like are cut in two with the stem stretched between, so their feet stay thin. Others are scaled whole.
- **A pair with only chars between is left as text.** It couldn't look different, and as text it keeps the font's kerning, which stops at an element's edge.
- **Only when paired, whatever they mean.** `(½` has a small bracket until `)` is typed. After that they stay grown, even while what's between them doesn't parse, as in `(1/▢)`, and even if the pair is a mistake, as in `(½]`. An input with no grammar never grows brackets.
- **Any brackets.** The input has no list of them: it draws the pairs the parse reports, as `bracketDepth` and `caretMatches` tag them. So brackets from someone else's grammar piece, made with strands' `definePairParselet`, grow as the built-in ones do.
- **The drawing is the input's own, not a plugin's.** It changes how a strand is drawn, which no extension point does, as the highlight and the caret aren't a plugin's either.

## Considered options

- **Typing brackets in pairs, as one bead with a slot**, as MathQuill does: rejected because brackets should be typed, deleted and left unmatched independently, as in a text field, and intervals such as `[0, 1)` mix them.
- **Measuring what's between the brackets, as the highlight is measured** (ADR 0026): rejected because static math has no JavaScript to measure with, and the brackets would have to be measured again whenever a font loads or a size changes.
- **CSS anchor positioning**, placing each bracket against the beads between them: rejected because an anchored element takes no room, so a bracket couldn't widen as it grows, and older browsers lack it.
- **A semantic style on the brackets** (ADR 0035): rejected because an attribute can't say how tall to be.

- **The input's own drawn shapes** (ADR 0034) as brackets: rejected because no one shape matches every font's brackets, so text brackets would still be needed beside them, and something would have to choose between the two.
- **Choosing by the type of what's between them**: rejected because whether a bead is tall is a guess, which the author of a new bead type couldn't correct.

## Consequences

- A strand's beads aren't always its element's direct children. CSS and tests that need a strand's own beads look for the nearest `[data-slot]` or `[data-root]` instead.
- Text just inside a group is `:first-child` of the group's body, which spacing.css already reads as after an opening bracket.
- Scripts after a grown pair, as in `(½)²`, sit where they do after any base, since a subsup can't see how tall the bead before it is.
- A curved bracket's ends get thicker as it's scaled. A math font has real drawings for each size.
- Firefox can't make a mark's width follow its height, so there a math font's brackets are given a fraction's width around anything but chars and scripts, and very tall ones can come a little close to what's between them.
