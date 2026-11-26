# A math font fits the input through a stylesheet alone

- **Status:** Accepted
- **Date:** 2026-11-25

The input draws its marks as stroked SVG shapes and its letters in a plain sans-serif, so that by default it looks like a text field (ADR 0025). Input authors often want a math font instead, and a math font's marks are filled outlines that come in a few drawn sizes and, above those, as pieces assembled to any height, all listed in the font's OpenType `MATH` table. Only the browser's own MathML layout reads that table; HTML and CSS can't reach the sizes or the pieces.

A math font now fits an input through its **font stylesheet** alone. A generator, shipped in `@math-libraries/input` as a function and the `math-font` command, reads a font's `MATH` table once and writes a stylesheet holding the `@font-face`, the font's marks and big operators as SVG data URIs, and the `--math-*` spacing numbers it can derive from the font's constants. The input ships a few fonts made the same way, starting with STIX Two Math, as `@math-libraries/input/fonts/<name>.css`. An input author imports the stylesheet and sets `createInput({ font: "<name>" })`, which only sets `data-math-font` on the input; the stylesheet's rules match that attribute, so a page can use two fonts, and an input without the option keeps the built-in drawing. The JavaScript knows the font's name and nothing else about it, and nothing is measured to use it.

The stylesheet draws a mark as mask layers on the mark element's `::before`, filled with `currentColor`:

- When the mark is short enough, one of the font's drawn sizes: the smallest at least 90% of the mark's height, centred and allowed to overflow, as TeX chooses. The mark is a size container whose height comes only from stretching in its grid row, and container queries on it choose the size.
- A radical (`√ ∛ ∜`) instead draws the smallest size at least as tall as the mark, scaled down evenly to fill its height exactly, and pinned to the top right so its top meets the rule. A font's radical sizes are far apart (STIX Two's jump from 1.19em to 1.85em), and a mark can't grow its line, so a size overflowing it hung far below its radicand: across a fraction's bar, or clipped at the bottom of a one-line input. It is never scaled up, and keeps its widest size's width, which the scaled sizes stay within.
- Above the largest size, the font's assembly: the end pieces at their natural size, a middle piece for braces, and the extender stretched between them, overlapping by the font's `minConnectorOverlap`.
- A mark lying across a stack uses the font's horizontal sizes and assembly when it has them, and the upright mark turned when it doesn't, as a built-in shape turns. A character the font draws only lying, such as `⏞`, stands upright as its lying drawing turned back, so every character the font draws is drawn both ways.
- The mark's width follows its height on a line fitted to the font's sizes, `clamp(min, slope·h + offset, max)`, through `aspect-ratio`. A mark whose sizes fit a line badly, off by more than 0.1em, such as STIX Two's radical, gets its widest size's width instead, with its sizes centred in it as a bar's or an arrow's are; only a radical is pinned to the top right.
- Big operators' signs get the font's display size, whichever operator it is.

## Considered options

- **Shapes passed in JavaScript** (`createInput({ marks })`): rejected because a font would then be code that every plugin's marks must be routed through, and the input would know the font, where a stylesheet keeps fonts entirely in CSS.
- **Reading the font in the browser at runtime**: rejected because it downloads the font again, needs a parser and a WOFF2 decoder on every page, draws fallback marks until it's done, and can't read installed fonts.
- **Stacking the Unicode bracket pieces (`⎛⎜⎝`) as text**: rejected because CSS can't see a glyph's ink, so the pieces can't be fitted together without seams, and fonts don't all have them.
- **Drawing marks with MathML**: rejected because an `<mo>` stretches to its MathML siblings, not to the HTML beside it.
- **A mark as wide as its widest size**: rejected because small parens were spaced far too loosely; a font's base paren is about half as wide as its widest size.

## Consequences

- A mark is a `<span>`, not an `<svg>`, since an `<svg>` has no `::before` and an element can't query its own size. The built-in drawing is an SVG inside it, hidden by a font stylesheet that draws that mark.
- A mark must sit in a grid row, as `beside` and `cells` are. In a flex row its width can't follow its height in any engine, because flexbox fixes widths before it stretches heights.
- No one declaration sizes the mark in every engine: Firefox doesn't carry a stretched height through `aspect-ratio`, and WebKit lags behind a percentage height when its row shrinks. Firefox gets `height: 100%` through `@supports (-moz-appearance: none)`, and the others are stretched. Tests measure the widths in every engine, so a change in an engine shows up.
- A size overflowing its mark must not let the input scroll, and any box reaching past the mark counts toward the input's scrollable overflow. So the mark's `::before` is the mark's box, its colour reaches past it as a spread `box-shadow`, which is only ink, and `mask-clip: no-clip` lets the mask show it. WebKit clips a mask to its box whatever `mask-clip` says, and has no `overflow-clip-margin`; where that's missing, the box reaches past the mark's ends instead and the input's contents clip what reaches past them up and down (`overflow-y: clip`), so in WebKit a size's ink past the input's line, and a little past a mark's sides, is cut off.
- Once a paren switches to its assembly, which is narrower than its largest size, it's spaced a little looser than it needs to be, since its width can't step back down.
- Forced colours replace background colours, so the stylesheet sets `forced-color-adjust: none` and `background-color: CanvasText` on marks under `forced-colors: active`. They would also force a big operator's sign text, hidden under its drawing by a transparent `-webkit-text-fill-color`, to show, so the sign takes `forced-color-adjust: none` too. Browsers don't print backgrounds by default, so marks set `print-color-adjust: exact` and its `-webkit-` form.
- The joins of an assembly are never perfect: each mask layer is rasterised on its own, so the overlap shows as slightly darker spots at low pixel densities, as in Chromium's own MathML.
- Marks drawn as masks are a little lighter than the same font's text, since text gets stem darkening and masks don't.
- Mark sizes, assemblies and big operators come from the font only. Letters are the font's upright letters until italics are decided with the rest of character typography, and the math axis stays half an x-height (ADR 0025), whatever the font's own axis height.
- Fonts are shipped exactly as their authors publish them, and the marks drawn from a font's outlines are licensed as the font is, beside its licence. The generator never converts or subsets a font.
