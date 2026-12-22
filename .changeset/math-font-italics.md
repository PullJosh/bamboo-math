---
"@bamboo-math/input": patch
---

Math fonts draw italic letters with their own italics instead of slanting their upright ones, so the `f` in `f(x)` has its curly descender. Euler Math has no separate italics and stays slanted, as does every font in browsers without `text-transform: math-auto`, such as Safari. Regenerate your own fonts' stylesheets with `math-font` to get this.
