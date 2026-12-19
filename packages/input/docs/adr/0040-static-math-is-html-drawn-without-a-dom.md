# Static math is HTML drawn without a DOM

- **Status:** Accepted
- **Date:** 2026-12-19

Apps show math that no one edits next to math that someone does: a question's prompt, a worked example, a student's submitted answer. Before #246, they drew it with a read-only input, which needs JavaScript on the page and takes part in the tab order, or with KaTeX, which looks and reads differently from the input beside it. Static math draws a strand as an input draws it, without being an input, and renders on a server, so the page needs no JavaScript to show it.

So `renderStatic(strand, options)`, in the package's main entry, returns an HTML string. It needs no DOM: bead renderers already return plain data (ADR 0012), and nothing measures the page to draw, since stretchy marks are CSS. It takes an input's `plugins`, `grammar`, `overrides`, `structsContext` and `font` options, with the same defaults, and a `label`. `<MathStatic>`, in `@bamboo-math/input-react` and `@bamboo-math/input-svelte`, puts its HTML in a component, which the framework's server rendering renders like any other.

- **The drawing is an input's.** Static math and the input both go through `bead-drawing.ts` (each bead's renderer, and the checks that it places each slot once) and `styledRuns` (each plugin's semantic styles, ADR 0035), worked out for a view that can't be changed and doesn't have focus. A test draws every example both ways and compares the elements.
- **It's styled by the same CSS.** Its root is `data-bamboo="static"` (ADR 0039), so the built-in stylesheets and a plugin's, scoped to `[data-bamboo]`, draw it with nothing more written. The text field's look is scoped to `[data-bamboo="input"]`, so static math takes its size and color from the text around it, as KaTeX's does.
- **Screen readers hear the input's reading.** The root is `role="math"`, labeled with what `readStrand` reads (#245), or the `label` option, and the drawing is `aria-hidden`.
- **Copying gives plain text.** The drawing can't be selected, and a visually hidden copy of the strand's plain-text form, as an input copies, sits beside it, so selecting across a sentence and copying gives `The area is (x+1)/2.`
- **No display mode.** An app that wants display math centers it with its own CSS, as it would an input.

## Considered options

- **MathML**, which screen readers and browsers understand natively: rejected for now because beads some plugins draw have no MathML of their own, and the drawing would no longer be the input's. A MathML rendering can come later, alongside this one.
- **A DOM function**, `drawStatic(element, strand)`, as `createInput` is: rejected because it can't run on a server without a fake DOM, and the page would need JavaScript to show the math.
- **Components that each build the HTML**: rejected because the three would drift. They're thin over `renderStatic`.
- **`role="img"`** in place of `role="math"`: kept as the fallback if a screen reader doesn't read the label of a `math` role.

## Consequences

- Static math is drawn as the input draws it, so a change to drawing changes both, and plugin authors write one stylesheet for both.
- The HTML holds only what bead renderers draw. What beads hold is escaped, and a renderer's tag or attribute name HTML can't write throws, so a strand can't put markup in the page.
- Chromium copies a line break where the drawing has stacked parts, such as a fraction, before the plain-text copy. Firefox and WebKit copy the plain text alone.
- A plugin's semantic styles see `focused: false` and `readOnly: true`, and no drag, as they would for a read-only input that doesn't have focus. Overlays aren't drawn.
- React's `<MathStatic>` wraps the HTML in a `<span>` with `display: contents`, since React can't place HTML without an element; Svelte's has no element of its own.
