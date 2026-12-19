---
"@bamboo-math/input": minor
"@bamboo-math/input-react": minor
"@bamboo-math/input-svelte": minor
---

Every styling name now starts with `bamboo` instead of `math`. The input's element is `data-bamboo="input"` (was `data-math-input`): drawing rules match `[data-bamboo]`, and only the text field's look matches `[data-bamboo="input"]`. `data-math-font` is `data-bamboo-font`, semantic styles are `data-bamboo-<name>`, custom properties are `--bamboo-*` (the `--math-input-*` ones lose `input`, as `--bamboo-caret-color`), and classes are `bamboo-*`, as `.bamboo-mark` and `.bamboo-help`. To update a stylesheet, replace `math` with `bamboo` in these names, and `[data-math-input]` with `[data-bamboo]`. Saved user preferences keep their `math-input:` keys.
