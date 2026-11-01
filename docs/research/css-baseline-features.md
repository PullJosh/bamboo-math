# Newer CSS features for laying out an editable math input

Follow-up to [How math libraries lay out math in the browser with CSS](./css-math-layout.md). That note concluded that `packages/input` should lay math out in flow CSS with em offsets, as MathQuill does, rather than with KaTeX/MathLive vlists, MathJax, native MathML or canvas. MathQuill's layout was designed in about 2011–2014. This note asks which CSS features that have since reached [Baseline](https://web-platform-dx.github.io/web-features/) would change the best way to do that, and ends with a concrete layout convention that built-in and custom bead renderers can follow.

Researched 2026-10-30. Claims are marked as in the earlier note: **Confirmed** (read in a primary source, cited), **Inference** (our reasoning, not stated by a source), **Measured** (checked in a browser for this note) and **Unverified** (plausible, not checked).

Sources:

| Source                                                                                                                          | Version                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [`web-features`](https://www.npmjs.com/package/web-features) (the data behind Baseline, [webstatus.dev](https://webstatus.dev)) | 3.44.0, read from its `data.json`                                                             |
| [`@mdn/browser-compat-data`](https://www.npmjs.com/package/@mdn/browser-compat-data) (BCD)                                      | 8.1.7, 2026-10-22                                                                             |
| CSS Box Alignment 3, Flexbox 1, Grid 2, Containment 2, Inline Layout 3                                                          | Editor's Drafts at drafts.csswg.org, fetched 2026-10-30 (Inline 3 dated 14 October 2026)      |
| [MathML Core](https://www.w3.org/TR/mathml-core/)                                                                               | W3C Candidate Recommendation Snapshot, 24 June 2025                                           |
| [wpt.fyi](https://wpt.fyi) results                                                                                              | Stable runs of 2026-10-30: Chrome 156, Firefox 159, Safari 27.2                               |
| Demos: [`apps/playground/src/pages/input/baseline-lab.astro`](../../apps/playground/src/pages/input/baseline-lab.astro)         | The playground's "Baseline lab" tab (`/input/baseline-lab`). Measured in Chromium 152, macOS. |

Every "Baseline" status below is web-features 3.44.0's. "Newly available" is `baseline: "low"` and "Widely available" is `baseline: "high"`, 30 months after the low date. Browser versions are the first version that web-features (from BCD) counts as supporting the feature; Edge is listed only where it differs from Chrome.

## Short answer

One feature changes the approach: **layout containment** (`contain: layout`, Widely available). It makes a box report _no_ baseline, so a grid, flex or inline-block container that would have taken its baseline from that box falls back to the next rule, which can be chosen. For a fraction it puts the baseline exactly at the bar's top edge, whatever the numerator and denominator hold. That replaces MathQuill's floated denominator plus zero-width space, and fixes this repo's off-axis fraction bars. With it, every construct the input draws gets its baseline from plain CSS rules that a renderer author can follow, with no measuring.

Two more help: **`align-self: last baseline`** (Widely available) lets a script layout export its base's baseline, so a superscript can rise with a tall base; but only if the base is inside the script's bead, which isn't how `subsup` works today. And **font-relative units** (`ex` is old; `cap`, `lh` are newly Widely available) let offsets follow the system font's own proportions instead of fixed em guesses.

The rest don't change the approach: `baseline-source` isn't in Safari, `alignment-baseline`/`baseline-shift` don't apply to HTML boxes in Chromium (despite their Baseline label), `text-box` trims only to text edges in Firefox, and subgrid, anchor positioning, container queries, `display: contents` and the MathML properties either don't fit flow layout or don't apply to HTML spans.

The conclusion of the earlier note stands, with one correction: keep MathQuill's model (strands as **inline** formatting, every bead one inline-level box that sits on the strand's baseline, offsets in em/ex), but use `inline-grid` + `contain: layout` instead of floats and zero-width spaces to place each bead's baseline.

## Summary

| Feature                                                      | What it would change for math layout                                                                          | Baseline (web-features 3.44.0); Chrome / Firefox / Safari                                                                                                        | Verdict                                                                                                             |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `contain: layout` (suppresses a box's baseline)              | Fraction baseline exactly at the bar; big operator baseline at its sign; no float/ZWSP trick                  | Widely available (low 2022-03-14, high 2024-09-14); 52 / 69 / 15.4                                                                                               | **Use.** The core of the convention. Measured in Chromium; WPT baseline-suppression tests pass in all three engines |
| Flex/grid `align-items`/`align-self: baseline`               | A grid bead can name which item gives its baseline (radicand next to a stretched sign)                        | Widely available; flex `baseline` low 2020-01-15, grid context 2017-10-17                                                                                        | **Use** inside beads, not for strands                                                                               |
| `align-self: last baseline` / `first baseline`               | A grid laid out as base under superscript can export the base's baseline, so scripts rise with tall bases     | Widely available (low 2022-12-13, high 2025-06-13); 108 / 52 / 16.2                                                                                              | **Use if** the base moves into the script's bead (a data-model change). Safari has a last-baseline bug (WPT)        |
| `baseline-source: first \| last`                             | Same as the last-baseline wrapper, one element fewer                                                          | **Not Baseline**: 111 / 115 / no                                                                                                                                 | Don't rely on it                                                                                                    |
| `alignment-baseline`, `baseline-shift`, `dominant-baseline`  | Align a bead's math baseline to the parent's; raise scripts with `baseline-shift`                             | `baseline-shift` Newly available 2026-03-24, `dominant-baseline` Widely available, `alignment-baseline` not Baseline; the Chrome/Safari support is SVG text only | **Don't use.** Measured: no effect on HTML boxes in Chromium 152                                                    |
| Subgrid                                                      | Beads sharing a strand's rows, so scripts align with "the line"                                               | Widely available (low 2023-09-15, high 2026-03-15); 117 / 71 / 16                                                                                                | **No.** Rows would be shared by the whole strand: a script would clear the tallest bead, not its base               |
| `text-box` / `text-box-trim` / `text-box-edge`               | Tight boxes from cap height to baseline: snug fraction gaps, caret and placeholder heights                    | Feature not Baseline; the properties Newly available 2026-08-18 (133 / 154 / 18.2) but Firefox only renders the `text` edges                                     | **Later.** Optional polish behind `@supports`                                                                       |
| `ex`, `cap`, `ic`, `lh`, `rlh`, `rcap`                       | Offsets that follow the actual font: axis at `0.5ex`, caret `1lh`                                             | `ex` Widely (forever); `cap` Widely (high 2026-06-11); `lh`/`rlh` Widely (high 2026-05-21); `ic` Widely; `rcap` Newly                                            | **Use** `ex` for the math axis and `lh` for the caret                                                               |
| `font-size-adjust`                                           | Keeps x-height steady across fallback fonts                                                                   | Newly available 2024-07-25; 127 / 118 / 17                                                                                                                       | Optional                                                                                                            |
| `ascent-override` etc. (`@font-face`)                        | Normalise a font's line box                                                                                   | Not Baseline: 87 / 89 / no                                                                                                                                       | **Irrelevant**: only for fonts we load, and we bundle none                                                          |
| `round()`, `mod()`, `rem()`; `min()`/`max()`/`clamp()`       | Snap rule thicknesses to whole pixels; keep a bar at least 1px                                                | `round()` Newly available 2024-05-17 (125 / 118 / 17.2); `min()`/`max()` Widely                                                                                  | **Use `max(1px, …)`** for rules now; `round()` once Widely available (2026-11-17)                                   |
| `math-depth` + `font-size: math`, `math-style`, `math-shift` | Script-level font scaling on HTML spans                                                                       | `math-style` Widely (high 2026-02-28); `math-depth` Newly 2026-03-24 (Safari 26.4); `math-shift` Newly 2025-12-12                                                | **No.** Only `math-depth` affects HTML, and it's just `0.71em` per level without a MATH table                       |
| `font-family: math`                                          | System math font (Cambria Math, STIX Two Math) for ∑, ∫, √                                                    | Newly available 2026-03-24; 109 / 149 / 26.2                                                                                                                     | Optional, for operator glyphs                                                                                       |
| `:has()`                                                     | Style a bead by what it contains or follows (sup-only subsup, script after a fraction) without renderer logic | Widely available (high 2026-06-19); 105 / 121 / 15.4                                                                                                             | Convenient, not structural                                                                                          |
| `display: contents`                                          | Drop wrapper boxes                                                                                            | The value is Widely available (2020); the feature isn't Baseline (focusable-element caveats)                                                                     | **No** on beads or slots: no box, so no `getBoundingClientRect` (ADR 0024)                                          |
| Container queries, `contain: size`                           | Style by a slot's size                                                                                        | Widely available (high 2025-08-14)                                                                                                                               | **No.** Size containment stops content from sizing the slot                                                         |
| Anchor positioning                                           | Place a script against its base's box                                                                         | Core Newly available 2026-01-13 (125 / 147 / 26); feature as a whole not Baseline                                                                                | **No.** Only for out-of-flow boxes, which don't size the line                                                       |
| `field-sizing`                                               | Content-sized form controls                                                                                   | Newly available 2026-06-16                                                                                                                                       | **Irrelevant**: the input isn't a form control                                                                      |

## The rules that decide everything

The earlier note's three CSS 2.2 rules still hold: an inline-block's baseline is its last line box; an `inline-table`'s is its first row; `vertical-align` has no effect on flex items. The newer specs add the rules below, and they are what make a better convention possible.

**Confirmed.** CSS Box Alignment 3 defines a box's baselines per layout model. A block container takes its first/last baseline set "from the first/last in-flow line box in the block container or the first/last in-flow block-level child in the block container that contributes a set of first/last baselines ... If there is no such line box or child, then the block container has no baseline set." ([Align §9.1](https://drafts.csswg.org/css-align-3/#baseline-export)). The same section says that "if a box that participates in baseline alignment has no baseline set, then its alignment baseline is synthesized", with "the alphabetic baseline from the line-under line", and that "inline-level boxes synthesize from their margin edges ..., and grid and flex items synthesize from their border edges".

**Confirmed.** A grid container's first baseline is "taken from the first available of": items in the first non-empty row that take part in first-baseline alignment; then those in last-baseline alignment; then "if any grid items intersecting that track have a baseline set in the relevant axis at all, take the baseline set from the first such grid item in grid order"; then "if there are any grid items at all, synthesize a baseline set from the first grid item in grid order" ([Grid 2 §11.6](https://drafts.csswg.org/css-grid-2/#grid-baselines)). A column flex container (one whose cross axis is the inline axis) takes its baseline from "the alignment baseline of the startmost/endmost flex item. (If that item has no alignment baseline parallel to the flex container's cross axis, then one is first synthesized from its border edges.)"; a row flex container takes it from the first items in baseline alignment, then the first-baseline group, then the last-baseline group, then the first item with a baseline ([Flexbox §8.5](https://drafts.csswg.org/css-flexbox-1/#flex-baselines)).

**Confirmed.** Layout containment: "For the purpose of the vertical-align property, or any other property whose effects need to relate the position of the layout containment box's baseline to something other than its descendants, the containment box is treated as having no baseline." It also makes the box an independent formatting context, a containing block for absolute and fixed boxes, and a stacking context, and turns its overflow into ink overflow ([Containment 2 §3.3](https://drafts.csswg.org/css-contain-2/#containment-layout)).

Put together: **a box with `contain: layout` is skipped when its container looks for a baseline, and if it is the box the container falls back to, the container's baseline is synthesized from that box's bottom edge.** That is what MathQuill's float + zero-width space was approximating. (**Inference** from the three rules.)

## Layout containment (`contain: layout`)

**What it does for math. Inference, then Measured.** Three constructs need a baseline that isn't any text line's baseline:

- **Fraction.** Make it `inline-grid` (or a column `inline-flex`) of numerator then denominator, and give the numerator `contain: layout`. The numerator has no baseline, so the grid's baseline is synthesized from the numerator's bottom border edge (Grid §11.6 step 4; Flexbox §8.5 for the column flex). Draw the bar as the denominator's `border-top`, and the baseline is exactly the top of the bar, independent of what either slot holds. Raise the fraction by `vertical-align: calc(0.5ex + bar / 2)` to put the bar's centre on the math axis.
- **Big operator.** Make it an `inline-block` of three blocks: upper limit, sign, lower limit, with `contain: layout` on the lower limit. The inline-block's baseline is the last block that contributes one (Align §9.1), which is now the sign's line.
- **A part that must not move the baseline**, such as an empty spacer, works the same way.

**Measured** (Chromium 152, lab sections 1 and 8, 32px serif). With the bar on the axis as the target, "bar − axis" for five numerator/denominator pairs (`x/y`, `(1/2)/y`, `x/(1/2)`, `((1/2)/3)/y`, `x/(1/(2/3))`, nested fractions using the same layout):

| Layout                                                    | bar − axis (px)                        |
| --------------------------------------------------------- | -------------------------------------- |
| This repo today (`inline-flex`, `vertical-align: middle`) | 0, 14.6, −14.6, 27.5, −27.5            |
| MathQuill (float + ZWSP, `vertical-align: -.4em`)         | −7.1 in every case (constant, tunable) |
| `inline-grid`, numerator `contain: layout`                | −0.1 in every case                     |
| Column `inline-flex`, numerator `contain: layout`         | −0.1 in every case                     |
| `inline-grid` without containment (control)               | 7.9, 33.6, 7.9, 57.2, 7.9              |

So containment does what MathQuill's trick does (a baseline independent of the contents) without the float, the extra zero-width-space element, or a magic offset: the offset is just "half an x-height plus half the bar". The control row confirms that without containment the grid takes the numerator's text baseline. For the big operator, the sign's baseline was 0.0px from the line's with limits `n`/`i=1`, `(1/2)`/`i=1`, `n`/`(1/2)` and two nested fractions.

When the bead isn't in inline formatting (a flex or grid item, where `vertical-align` is ignored), the same raise can come from the numerator itself: `padding-bottom: raise + gap; margin-bottom: −raise`. The baseline is still the numerator's bottom border edge, and the bar sits `raise` above it. **Measured:** −0.1px in every case, both in inline text and inside an `inline-flex; align-items: baseline` strand (lab sections 1 and 4); the `vertical-align` version is off by a constant 7.9px in the flex strand, as expected.

**Status. Confirmed.** web-features `contain-layout`: Widely available, low 2022-03-14, high 2024-09-14; Chrome 52, Edge 79, Firefox 69, Safari 15.4 ([webstatus.dev](https://webstatus.dev/features/contain-layout)).

**Interop. Measured (wpt.fyi API, 2026-10-30).** All six `css/css-contain/contain-layout-baseline-00{1..6}.html` reftests pass in Chrome 156, Firefox 159 and Safari 27.2. They cover an inline-block with `contain: layout` getting a synthesized baseline (001, 005), flex and grid items with `contain: layout` being "treated as having no baseline, for that reason their baseline is synthesized from the ... border box when they're baseline aligned" (002, [003](https://wpt.live/css/css-contain/contain-layout-baseline-003.html)), table cells (004), and a contained block-level child inside an inline-block being skipped (006, the big-operator case). **Unverified:** the exact fraction case (a grid or column flex container synthesizing _its own_ baseline from a contained first item) isn't one of those tests; it goes through the same "no baseline set" path, but it has only been measured in Chromium. Safari fails one neighbouring test, [`grid-container-baseline-first-item-in-grid-order.html`](https://wpt.live/css/css-grid/alignment/grid-container-baseline-first-item-in-grid-order.html) (mixed first- and last-baseline items in the first row), so grid baseline export in WebKit has rough edges.

**Side effects. Inference.** Each contained slot is a stacking context and a containing block for absolutely positioned descendants. The caret's line is an absolutely placed `::after` inside the caret's own `position: relative` box (`base.css`), so it is unaffected. The slot's overflow becomes ink overflow, so it can't make the input scroll further; slots are sized by their content anyway. Layout containment doesn't change `getBoundingClientRect`, so ADR 0024's hit testing is unaffected.

## Flex and grid baseline alignment

**What it does for math. Confirmed (spec), Inference.** Inside one bead, `align-self: baseline` on an item makes that item's baseline the container's (Grid §11.6 step 1, Flexbox §8.5). That's how a bead says "my baseline is this child's", where the child isn't the first. Example: a radical as `inline-grid` of [sign SVG, radicand]: the sign stretches to the row's height and the radicand, with `align-self: baseline`, gives the bead its baseline.

**Measured** (lab section 6). Without `align-self`, Chromium took the grid's baseline from the SVG sign's bottom edge, putting the radicand's baseline 8.9px (`√x`) to 29.5px (`√(1/2)`) above the line's. Grid §11.6 step 3 says to take it from "the first such grid item" that has a baseline set, which should skip a replaced element with no baseline and pick the radicand. Whether an SVG "has a baseline set" is the ambiguous part: CSS Inline 3 synthesizes one for atomic inlines at their margin edge ([Inline 3 §A.3](https://drafts.csswg.org/css-inline-3/#baseline-synthesis-box)). With `align-self: baseline` on the radicand the offset was 0.0px in every case, and the sign was exactly as tall as the radicand's box. So: **always name the baseline item with `align-self: baseline`** rather than relying on step 3.

**For strands. Inference, Measured.** A strand could be an `inline-flex` row with `align-items: baseline`. It works (lab section 4), but it gains nothing over inline formatting and loses `vertical-align` for every bead in it (Flexbox §3), which is the bug in this repo today: a superscript inside a slot doesn't rise (lab section 2: rise 0.0px with today's flex slots, 12.1px with an inline slot and an inline-block superscript). Flex also wraps differently and has no line-breaking story. Keep strands as inline formatting.

**`last baseline`. Confirmed (spec).** If any items in a row flex container's first line "participate in last baseline alignment along the main axis, generate a baseline set from their shared alignment baseline" (Flexbox §8.5). So a one-item `inline-flex` whose item has `align-self: last baseline` exports that item's _last_ baseline as its own first baseline, which is what an inline-level box uses. See "Scripts" below for why that matters.

**Status. Confirmed.** web-features `flexbox`: `align-items: baseline` Widely available (low 2020-01-15; Chrome 29, Edge 79, Firefox 28, Safari 9). `first baseline` low 2020-01-15 (Chrome 59, Firefox 52, Safari 11). `last baseline` Widely available, low 2022-12-13, high 2025-06-13 (Chrome 108, Firefox 52, Safari 16.2). Grid alignment (`align-items`/`align-self` in a grid context) came with `grid`: low 2017-10-17 (Chrome 57, Edge 16, Firefox 52, Safari 10.1) ([webstatus.dev flexbox](https://webstatus.dev/features/flexbox), [grid](https://webstatus.dev/features/grid)).

**Interop. Measured (wpt.fyi).** Safari 27.2 fails [`flexbox-baseline-and-last-baseline-groups-line-size.html`](https://wpt.live/css/css-flexbox/flexbox-baseline-and-last-baseline-groups-line-size.html) (0/2; Chrome and Firefox 2/2): with a `baseline` item and a `last baseline` item in one flex line, it sizes the line as if they were one group. In `grid-self-baseline` tests Firefox passes 25/54 subtests and Safari 37/54, Chrome 54/54, mostly cyclic-sizing and two-dimensional cases. **Inference:** a bead that uses one baseline-aligned item per row avoids those cases.

## `baseline-source`

**What it does. Confirmed.** `baseline-source: auto | first | last`; "auto: Specifies last-baseline alignment for inline-block, first-baseline alignment for everything else" ([Inline 3 §4.2.1](https://drafts.csswg.org/css-inline-3/#baseline-source)). It would let an `inline-grid` export its last row's baseline directly.

**Measured** (lab section 3). An `inline-grid; baseline-source: last` with the base in its last row put the base's baseline on the line in Chromium, and is equivalent to the `inline-flex` + `align-self: last baseline` wrapper.

**Status. Confirmed.** Not Baseline: Chrome 111, Edge 111, Firefox 115, no Safari ([webstatus.dev](https://webstatus.dev/features/baseline-source)). WPT: Chrome 241/259, Firefox 255/259, Safari 125/259 subtests ([wpt.fyi](https://wpt.fyi/results/css/css-inline/baseline-source)). It's proposed for Interop 2027 ([web-platform-tests/interop#1450](https://github.com/web-platform-tests/interop/issues/1450)). **Verdict:** don't depend on it; the last-baseline wrapper does the same with Widely available features.

## `alignment-baseline`, `baseline-shift`, `dominant-baseline`

**What they'd do. Confirmed (spec).** CSS Inline 3 makes `vertical-align` a shorthand for `baseline-source`, `alignment-baseline` and `baseline-shift` ([§4.2](https://drafts.csswg.org/css-inline-3/#propdef-vertical-align)). `alignment-baseline` "applies to: inline-level boxes, flex items, grid items, table cells, and SVG text content elements" ([§4.2.2](https://drafts.csswg.org/css-inline-3/#alignment-baseline-property)), and its `mathematical` value is the "center baseline around which mathematical characters are designed. Assigned to math in OpenType" ([§3.1](https://drafts.csswg.org/css-inline-3/#baseline-types)). For an atomic inline with no baseline, the math baseline is synthesized "halfway between its line-under and line-over margin edges" ([§A.3](https://drafts.csswg.org/css-inline-3/#baseline-synthesis-box)). So `alignment-baseline: mathematical` on a matrix would centre it on the parent's math axis, and it would do so in a flex or grid item, where `vertical-align` can't.

**Status. Confirmed.** web-features: `baseline-shift` Newly available 2026-03-24 (Chrome 1, Firefox 149, Safari 4); `alignment-baseline` not Baseline (its `text-before-edge`/`text-after-edge` values aren't in Firefox; the property itself low 2026-03-24, Firefox 149); `dominant-baseline` Widely available (low 2020-01-15). The Chrome 1 / Safari 4 versions are their SVG text support.

**Measured** (lab section 9, Chromium 152). `baseline-shift: 0.5em` on an inline box or inline-block, and `alignment-baseline: mathematical` or `central` on an inline-block, moved nothing (rise 0.0px); `vertical-align: middle` moved the same box down 3.1px. `CSS.supports("baseline-shift", "0.5em")` is `true`, so feature detection can't tell. WPT agrees: [`baseline-shift-sub-super.html`](https://wpt.fyi/results/css/css-inline/baseline-shift) passes 2/2 in Firefox and 0/2 in Chrome and Safari. **Unverified:** whether Firefox 149+ applies them to HTML boxes; open the lab there.

**Verdict:** a "Baseline" label here is misleading for HTML. Use `vertical-align` (which these longhands are meant to equal), and `vertical-align: middle` for centring.

## Subgrid

**What it would do. Inference.** If a strand were an `inline-grid` with, say, three rows (above, main, below) and every bead a subgrid spanning them, a superscript bead could put its content in the "above" row and so sit above the tallest thing in the main row without measuring.

**Why not. Inference.** Rows are shared by the whole strand, so in `x² + ½` the 2 would rise to clear the fraction, not the x. TeX and MathML Core shift a script by its own base's height ([MathML Core §3.4](https://www.w3.org/TR/mathml-core/#subscripts-and-superscripts-msub-msup-msubsup)). It also turns every strand into a grid, which brings back the `vertical-align` problem. Matrices don't need it: their entries are already direct grid items.

**Status. Confirmed.** Widely available, low 2023-09-15, high 2026-03-15; Chrome 117, Firefox 71, Safari 16 ([webstatus.dev](https://webstatus.dev/features/subgrid)).

## `text-box`, `text-box-trim`, `text-box-edge`

**What it does. Confirmed (spec).** `text-box-trim` applies to "block containers, multi-column containers, and inline boxes" and trims a side "to match its content edge to the metric specified by `text-box-edge`" (`text`, `cap`, `ex`, `alphabetic`, ...). `text-box-edge: auto` "uses the value of line-fit-edge, interpreting leading (the initial value) as text" ([Inline 3 §6.2–6.3](https://drafts.csswg.org/css-inline-3/#text-box-trim)).

**For math. Inference, Measured.** Trimming a slot to `cap alphabetic` makes its box run from cap height to the baseline: lab section 7 measured an `Hx` slot going from 29.5px above / 8.9px below the baseline to 21.2px above / 0px below. That would make fraction gaps and the caret's height independent of the font's line gap, and give empty-slot placeholders a predictable size. It doesn't help with baselines: the baseline doesn't move.

**Status. Confirmed.** The `text-box` feature isn't Baseline. Its properties are Newly available from 2026-08-18 (Chrome 133, Firefox 154, Safari 18.2), but BCD's `css.types.text-edge` has Firefox only in "preview", with the note "Rendering not implemented (only parsing and serialization)". So in Firefox stable, trimming works only to the `text` edges (what `auto` gives) ([webstatus.dev](https://webstatus.dev/features/text-box)). **Verdict:** optional polish, under `@supports (text-box: trim-both cap alphabetic)`, never something the layout depends on.

## Font-relative units, `font-size-adjust`, font metric overrides

**What they do. Inference.** Without a bundled font or metric tables, the only font metrics CSS can read are its font-relative units. `1ex` is the x-height, `1cap` the cap height, `1ic` the CJK water ideograph's advance, `1lh` the element's computed line height and `rlh` the root's. CSS Inline 3 notes the math axis can be derived from the centre of the minus sign ([§A.2](https://drafts.csswg.org/css-inline-3/#baseline-synthesis-fonts)); CSS 2's `vertical-align: middle` already uses half the x-height. So `0.5ex` is the math axis for whatever system font is in use, and offsets in `ex` (the bar's raise, a superscript's rise) follow the font instead of being em guesses tuned to one font, as MathQuill's are. `1lh` gives the caret exactly the strand's line height, instead of today's `1.2em`.

**Measured** (lab section 5). An `inline-grid` matrix with `vertical-align: middle` had its vertical centre within 0.05px of baseline − 0.5ex, with and without a fraction inside, with and without `contain: layout`.

**Status. Confirmed.** `ex` Widely available forever (low 2015-07-29). `cap` Widely available (low 2023-12-11, high 2026-06-11; Chrome 118, Firefox 97, Safari 17.2). `lh` and `rlh` Widely available (high 2026-05-21; `lh` Chrome 109, Firefox 120, Safari 16.4). `ic` Widely available (high 2025-04-03). `rcap` Newly available 2026-01-13. `font-size-adjust` Newly available 2024-07-25 (Chrome 127, Firefox 118, Safari 17), useful only to keep x-heights steady when a fallback font kicks in. `ascent-override`, `descent-override` and `line-gap-override` (`font-metric-overrides`) aren't Baseline (Chrome 87, Firefox 89, no Safari), and they are `@font-face` descriptors, so they only apply to fonts we load: **irrelevant** without a bundled font.

**Caveat. Inference.** `ex` in a `vertical-align` or `margin` resolves against the element's own font. If a bead shrinks its own `font-size`, its `0.5ex` is no longer the surrounding axis (the lab compensates with `calc(0.5ex / 0.9)`). Simpler: shrink the slots, not the bead's root element.

## CSS math functions

**What they do. Inference.** Thin rules are where every library has zoom bugs (KaTeX's vanishing fraction lines, MathQuill #500; see the earlier note). `border-top: max(1px, 0.06em) solid` keeps the bar at least one CSS pixel; `round(nearest, 0.06em, 1px)` would also keep it a whole number of CSS pixels. Neither fixes device-pixel snapping at fractional zoom (1 CSS px is 1.25 device px at 125%). `calc()` with `ex`/`em` mixes is what the convention below needs, and has been Widely available since 2015.

**Status. Confirmed.** `min-max-clamp` Widely available (low 2020-07-28). `round-mod-rem` Newly available 2024-05-17 (Chrome 125, Firefox 118, Safari 17.2), so it becomes Widely available on 2026-11-17.

## MathML's CSS properties on HTML

**What they do. Confirmed (spec).** `math-style`, `math-shift` and `math-depth` "apply to: All elements". `math-style: compact` and `math-shift: compact` change only MathML layout (operator sizes, script shifts) and, for `math-style`, when `math-depth: auto-add` increments. `math-depth` with `font-size: math` scales the font by the font's `MATH` table script percentages, else by "C be 0.71" per level, applied to the inherited size ([MathML Core §4.3–4.5](https://www.w3.org/TR/mathml-core/#the-math-script-level-property)). `display: math` on a non-MathML element computes to `flow` ([§4.1](https://www.w3.org/TR/mathml-core/#new-display-math-value)).

**For HTML spans. Inference.** Only `math-depth: add(1); font-size: math` does anything, and with a system font that has no `MATH` table that's `0.71em` per level, which plain `em` already does everywhere. With `font-family: math` it would use Cambria Math's or STIX Two Math's own percentages. The earlier note said script scaling needs a `MATH` table; that's only true of the table's percentages, since the 0.71 fallback applies without one.

**Status. Confirmed.** web-features `mathml` (by compat key): `math-style` Widely available (high 2026-02-28; Chrome 109, Firefox 117, Safari 14.1); `math-depth` Newly available 2026-03-24 (Chrome 109, Firefox 117, Safari 26.4); `math-shift` Newly available 2025-12-12 (Chrome 109, Firefox 146, Safari 26.2); `display: math` not Baseline (Chrome 109 only). `font-family: math` Newly available 2026-03-24 (Chrome 109, Firefox 149, Safari 26.2). **Verdict:** no layout use. `font-family: math` is worth trying on operator signs (∑, ∫, √ when drawn as text), as a stack ending in the user's font.

## Other candidates

- **`:has()`.** Widely available (high 2026-06-19; Chrome 105, Firefox 121, Safari 15.4). Lets CSS see a subsup with an empty sub slot, or a subsup after a fraction (`.math-fraction + .math-subsup`), so authors don't need renderer logic for classes like `math-subsup-sup-only`. **Inference:** it can't read heights, so it doesn't fix scripts over tall bases.
- **`display: contents`.** The value has been Widely available since 2020 (Chrome 65, Firefox 37, Safari 11.1); the feature isn't Baseline because of how engines handle it on focusable elements. A `display: contents` element has no box, so `getBoundingClientRect` returns an empty rect. **Not for beads or slots** (ADR 0024 hit tests their boxes).
- **Container queries.** Widely available (high 2025-08-14). Size queries need size containment on the container, which stops content from sizing it. **Not useful** for content-sized math.
- **Anchor positioning.** The core properties are Newly available 2026-01-13 (Chrome 125, Firefox 147, Safari 26); `position-anchor` only 2026-09-14 (Chrome 151, Safari 27); the feature as a whole isn't Baseline. A superscript could be placed at `bottom: anchor(--base top)`, but only an absolutely positioned box can be anchored, and an absolute box doesn't size the line or the input. **Inference:** fine for overlays (a selection outline), not for layout.
- **`field-sizing`.** Newly available 2026-06-16. Only for form controls; the input draws spans. **Irrelevant.**

## Scripts over tall bases (MathQuill #49)

**The constraint. Confirmed (repo).** `subsup` is its own bead, after its base in the strand; its renderer has only `sup` and `sub` slots (`renderers.ts`). Nothing in CSS lets a box size or shift itself by its previous sibling's height, so with this data model a superscript's rise is a fixed offset, as in MathQuill (**Inference**, after ruling out subgrid, `:has()` and anchor positioning above).

**If the base were inside the bead. Measured** (lab section 3, Chromium 152). A grid with the base in row 2, column 1 and the superscript in row 1, column 2 with `margin-bottom: −0.95em` (so it overlaps the base's box by a fixed amount) puts the superscript right on top of whatever the base is. To export the base's baseline, the grid is the only item of an `inline-flex` with `align-self: last baseline`. Results, superscript `2` on three bases:

| Layout                                            | Base `x`: base offset / sup rise / overlap | Base `½`        | Base `(½)/3`    |
| ------------------------------------------------- | ------------------------------------------ | --------------- | --------------- |
| `inline-flex` > grid, `align-self: last baseline` | 0 / 14.6 / 21.3 px                         | 0 / 29.1 / 21.3 | 0 / 60.9 / 21.3 |
| `inline-grid; baseline-source: last`              | 0 / 14.6 / 21.3                            | 0 / 29.1 / 21.3 | 0 / 60.9 / 21.3 |
| `inline-block` > grid                             | 14.6 / 0 / 21.3                            | 29.1 / 0 / 21.3 | 60.9 / 0 / 21.3 |
| Fixed offset (MathQuill-style)                    | 0 / 13.4 / 21.9                            | 0 / 13.4 / 21.9 | 0 / 13.4 / 21.9 |

The superscript rises with the base and the base stays on the line. The `inline-block` wrapper fails in Chromium: it took the grid child's _first_ baseline (the superscript's), although Align §9.1 says a block container's last baseline comes from its last block-level child's last baseline set. **Unverified** as a Chromium bug; no bug report found. **Unverified in Gecko and WebKit**, and WebKit's last-baseline line sizing fails WPT (above).

**Inference.** So clearing tall bases is possible in flow CSS without measuring, but it is a data-model decision, not a CSS one: the base would have to be a slot of the script bead (as `msup` does), which changes editing (what Backspace and arrow keys do around a script). That should be its own issue. With today's model, keep fixed offsets, in `ex`.

## What remains untested

Everything marked Measured was measured only in **Chromium 152** (the Claude desktop app's browser pane, macOS, 32px serif, 100% zoom). Not tested: **Gecko and WebKit** (the lab page prints its user agent and keeps its numbers in `window.baselineLab`, so it can be opened there as is), browser zoom other than 100%, Windows display scaling, and forced-colors mode. The fraction convention rests on behaviour that WPT's containment tests check in all three engines, but its exact case and the last-baseline script wrapper are Chromium-only so far.

Since then, the convention has been built into the input's renderers and measured in all three engines; see [What building it showed](#what-building-it-showed) at the end of this note.

## Does this change the optimal approach?

**Inference.** Not the family: flow CSS with em/ex offsets, one inline-level box per bead, strands as inline formatting, is still right, for the earlier note's reasons (any font, no metrics, per-bead redraw, plain HTML renderers). What changes is how each bead sets its baseline. MathQuill had only CSS 2's "an inline-block's baseline is its last line", so it moved boxes out of flow to choose that line. Now `contain: layout` and `align-self: baseline` let a bead name its baseline directly, and grids lay out the parts. Compared with MathQuill:

| MathQuill fault                                 | With these features                                                                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fractions "somewhat arcane" (float + ZWSP)      | `inline-grid`, contained numerator, bar as the denominator's `border-top`. No extra element, no float (Measured)                                        |
| Magic offsets (`-.4em`, `.5em`) tuned to a font | Offsets in `ex` derived from the axis (Measured for fractions and matrices)                                                                             |
| Scripts don't clear tall bases (#49)            | Only fixable by putting the base in the script's bead; then a grid + `last baseline` does it in CSS (Measured, Chromium). With today's model: unchanged |
| Sub-pixel / zoom bugs                           | `max(1px, …)` rules now, `round()` later; not solved                                                                                                    |
| Brackets and radicals stretched by abs. SVG     | Same SVG idea, but as a grid item that stretches with its row, no absolute positioning (Measured)                                                       |

This repo's own two bugs go away: `vertical-align` works at every depth because slots hold inline content, not flex items, and fraction bars sit on the axis whatever the slot heights.

## Recommended layout convention

The rules, in the order an author needs them (**Inference**, built from the measurements above):

1. **A strand is one line of inline content.** The root and every slot are block containers (an `inline-block`, or a grid/flex item, which is blockified anyway) holding their beads as inline-level boxes, with `white-space: nowrap`. A slot is never itself a flex or grid container.
2. **A bead is one inline-level box that sits on its strand's baseline.** A char bead is text. Any other bead's root is `inline-block` or `inline-grid` with `vertical-align: baseline` (the default), or a length in `ex`/`em` to raise or lower it, or `middle` to centre it on the axis. Don't change the root's `font-size`; size the slots instead, so `ex` in the root is the surrounding text's.
3. **The bead's CSS baseline is its math baseline.** Choose it with one of these, in order of preference:
   - **A text line**: a single-row bead with text first (a char-like bead, `lim`) needs nothing.
   - **`align-self: baseline`** on the grid item whose baseline it is (a radical's radicand).
   - **`contain: layout`** on the item the container would otherwise take it from: on a grid's first item to make the baseline that item's bottom edge (a fraction's numerator), or on an inline-block's trailing blocks so an earlier block's line counts (a big operator's lower limit).
   - **`vertical-align: middle`** when there's no meaningful baseline (matrices, piecewise and system).
4. **Marks are drawn in the box, in the mark colour.** Bars are borders (`max(1px, 0.06em)`, `var(--math-input-mark-color)`). Stretchy signs are inline SVGs with `preserveAspectRatio="none"`, `stroke`/`fill` `currentColor` under `color: var(--math-input-mark-color)`, placed as grid items that stretch with their row. Both follow forced colours.

Per construct:

| Construct    | Root                                         | Baseline from                                                                          | Offset                                                             |
| ------------ | -------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Strand, slot | block container, inline content              | its line                                                                               | none                                                               |
| Fraction     | `inline-grid`: numerator, denominator        | numerator `contain: layout` (bottom edge = top of bar); bar = denominator `border-top` | `vertical-align: calc(0.5ex + bar / 2)`                            |
| Superscript  | `inline-block` (today's subsup bead)         | its slot's line                                                                        | `vertical-align` in `ex`, fixed (doesn't clear tall bases)         |
| Sub + sup    | `inline-grid`: sup, sub                      | sup `contain: layout` (bottom edge = the gap); not measured                            | `vertical-align` in `ex` to centre the gap a little below the axis |
| Radical      | `inline-grid`: index, sign SVG, radicand     | radicand `align-self: baseline`; radicand `border-top` is the bar                      | none                                                               |
| Big operator | `inline-block` of blocks: upper, sign, lower | lower limit `contain: layout`, so the sign's line                                      | none                                                               |
| Matrix       | `inline-grid` of brackets and an entry grid  | none needed                                                                            | `vertical-align: middle` (centre on the axis)                      |
| Caret        | zero-width `inline-block`                    | its bottom edge                                                                        | `height: 1lh; vertical-align: text-bottom` (instead of `1.2em`)    |

A fraction then needs only this (a variant of the lab's `g-frac`, which shrinks the root instead of the slots):

```css
.math-fraction {
  --bar: max(1px, 0.06em);
  display: inline-grid;
  text-align: center;
  vertical-align: calc(0.5ex + var(--bar) / 2);
}
.math-fraction > [data-slot] {
  font-size: 0.9em;
}
.math-fraction-numerator {
  contain: layout;
  padding-bottom: 0.1em;
}
.math-fraction-denominator {
  border-top: var(--bar) solid var(--math-input-mark-color);
  padding-top: 0.1em;
}
```

**What a custom renderer author has to do.** Return one root element from `h(...)` styled `inline-block` or `inline-grid`, put each `slot(...)` in it as a block-level part (a grid item, or a `display: block` child), and answer one question in CSS: _where is my baseline?_ Usually that's "on the line of my main slot" (nothing to do, or `align-self: baseline` on it), "at an edge" (`contain: layout` on the part above that edge), or "centred" (`vertical-align: middle`). Don't make slots flex or grid containers, don't use `display: contents` on anything that has a `data-bead` or `data-slot`, and use `ex`/`em` for offsets. That's simpler than MathQuill's convention, which an author couldn't follow without knowing the float trick, and simpler than this repo's today, whose `align-items: center` everywhere is what can't put things on a baseline.

The convention is public API through `defineRenderer`, so once chosen it should be recorded in an ADR and in the renderer docs. Per `AGENTS.md`, the `apps/docs` content is for a human to write.

## What building it showed

Added 2026-10-31, after the built-in renderers were rewritten to this convention (commit `159c43a`) and a drawing API for bead renderers was designed on it (`packages/input/docs/adr/0025-bead-renderers-lay-out-with-stack-beside-cells-and-mark.md`). **Measured** here means measured with Playwright in Chromium 156, Firefox 157 and WebKit 27.2, unless a line says otherwise. Two playground tabs hold the demos: "Rendering" (`/input/rendering`) draws the input beside KaTeX and MathQuill, and "Baseline basics" (`/input/baseline-basics`) shows each technique with plain rectangles, a pass/fail readout and toggles to break it.

**The convention holds in all three engines. Measured.** At 32px, every fraction bar was within 0.5px of the math axis whatever its slots held (Chromium −0.45, Firefox −0.46, WebKit −0.2, constant across five fractions), every radicand's baseline was exactly on the line, and matrices, piecewise functions and systems had their middles within 0.02px of the axis. This closes the Chromium-only caveat above for fractions, radicals and axis-centred constructs.

**Grids take their baseline from the first row only, in every engine. Measured.** Giving a later grid item `order: -1` (first in grid order but placed in a later row) and containing every item in the first row did not move the baseline to that item: all three engines still synthesized it from the first row. So "the bottom edge of part _i_" needs part _i_ to be first, or the parts down to it wrapped in one contained element that is.

**A contained wrapper puts the baseline at any part's edge. Measured.** A column flexbox with `contain: layout` and `row-gap: inherit`, around parts 0…_i_, as a grid's first item, put the baseline exactly below part _i_ (past its bottom margin), with 5–9px margins on every part and a 7px row gap. Around parts 0…*i*−1 it puts the baseline exactly at the top of part _i_, but only when there are no margins or gap between them: they put space between the wrapper and the part, and the baseline stays at the wrapper's edge. In **Firefox**, a wrapper that is itself a grid did not work (off by 23–154px): Firefox ignored its containment. A block or flex wrapper works in all three.

**Which line a stack is read by depends on where it is. Measured.** An inline-block stack with `contain: layout` only on the parts after part _i_ sits on part _i_'s line in a line of text, which reads its last baseline. As a grid item aligned by `baseline`, it's read by its first baseline and sat on part 0's line instead (37px off at 32px). Containing every part except part _i_ makes its first and last lines the same, and it's right in both places. Relatedly, an inline-block holding two column flexboxes took the first flexbox's _first_ baseline, not its last.

**Raising a box that isn't in a line of text. Measured.** `vertical-align` is ignored on a grid or flex item, so a nested construct can't be raised with it. Four ways, raising by 20px and lowering by 10px, for a line baseline and an edge baseline:

| Method                                                                                   | Right place                                | Parent makes room           |
| ---------------------------------------------------------------------------------------- | ------------------------------------------ | --------------------------- |
| `vertical-align`                                                                         | No (ignored)                               | —                           |
| `position: relative; top` (or a transform)                                               | Yes                                        | No: it overflows its parent |
| Padding plus a negative margin on the edge part                                          | Only for an edge baseline, and only upward | Yes                         |
| A "line holder": a block with `line-height: 0` around it, so it's back in a line of text | Yes                                        | Yes                         |

**Centring belongs to the box being centred. Measured.** With a grid of cells between two stretched marks in a baseline-aligned row: if the cells centre themselves (in a line holder), the row stays on the text baseline and a text part beside them stays on it too. If the cells line up by their first row and the row is centred instead, a text part in the row is lifted off the baseline with them (18px with two rows, 46px with three).

**Surprises from writing the renderers. Measured in Chromium; the test suite then passed in all three engines.**

1. **An SVG keeps its `viewBox`'s aspect ratio as its natural size**, even with `preserveAspectRatio="none"`: a 0.45em-wide brace asked for a 4.5em-tall row. `contain: size` removes the natural size.
2. **A grid aligns a replaced element to the start by default.** `align-self: normal` behaves as `start` for an SVG, so a stretchy mark needs `align-self: stretch`.
3. **A catch-all default outranks a bead's own rule.** `[data-math-input] [data-bead]:not([data-bead="char"])` has more specificity than `[data-math-input] .math-fraction`, so defaults go in `:where()`.
4. **A caret taller than a slot's line grows the slot.** With slots at `line-height: 1.15`, the fraction grew 1–6px as the caret entered. A zero-height caret fixed that but `scrollIntoView` then showed only its baseline; a full-height box with negative vertical margins, so its margin box is an empty point on the baseline, fixes both.
5. **An empty slot has no line, so no baseline.** It sat on its bottom edge until the caret entered and made a line. A zero-width space in `::before` makes every empty slot one ordinary line.
6. **Anchoring a lone script by an edge follows TeX.** A lone superscript anchored by its bottom (at 0.5ex) and a lone subscript by its top (at 0.8ex, TeX's "at most four fifths of an x-height") let tall scripts clear the base. A lone subscript then drops 0.2em in all three engines, against TeX's 0.15–0.25em.
7. **Slot widths change where clicks land.** Full-width slots in a fraction made clicks above the ends of a wide bar land beside the fraction, by ADR 0024's nearest-gap rule. Drawing the bar as the fraction's own grid row lets slots stay as wide as their content.
8. **Big glyphs still need font-tuned numbers.** ∑ at 1.6em lowered 0.35em, and ∫ at 2.2em lowered 0.6em, look right in the default serif; the baseline techniques don't remove these.
