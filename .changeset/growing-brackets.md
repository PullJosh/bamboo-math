---
"@bamboo-math/input": minor
"@bamboo-math/input-react": minor
"@bamboo-math/input-svelte": minor
---

Matching brackets grow to fit what's between them, as in `(½)`, `|½|` and `sin(½)`, in inputs and static math. They're the text font's own brackets, stretched, or a math font's. They're still typed one at a time, and grow once both are there, even around something unfinished. A grown pair is drawn in a `.bamboo-brackets` element, so a strand's beads aren't always its element's direct children: a stylesheet that relied on `>` there needs a descendant selector.
