# Styling names start with bamboo

- **Status:** Accepted
- **Date:** 2026-12-19

Every public name the input styles with started with `math`: the root's `data-math-input`, `data-math-font`, the semantic-style attributes the input writes as `data-math-<name>` (ADR 0035), the `--math-input-*` and other `--math-*` custom properties, the `math-` classes of built-in drawings (ADR 0029) and the `math-input-blink` keyframes. `math` is generic enough that another math library on the same page could use the same names. And static math (#246), which draws a strand as an input does without being one, needs a scope it shares with the input that doesn't say "input".

So every public styling name now starts with the project's name, `bamboo`, in one breaking change while the packages are at 0.1:

- **The root says what it is in one attribute's value**: `data-bamboo="input"`, and `data-bamboo="static"` for static math. Everything that draws math, the built-in stylesheets and a plugin's alike, is scoped to bare `[data-bamboo]`, so a plugin's stylesheet draws its beads the same in an input and in static math with nothing more written. What makes an input a text field (its border, padding, width, control font and colors, focus ring and disabled look) is scoped to `[data-bamboo="input"]`.
- **Other attributes** follow it: `data-bamboo-font`, `data-bamboo-<name>` for semantic styles, and `data-bamboo-focus`, `data-bamboo-help`, `data-bamboo-live-region` and `data-bamboo-drag-cover` inside the input.
- **Custom properties** are `--bamboo-*`. Those that were `--math-input-*` lose the `input`, as `--bamboo-caret-color`, since most of them, such as `--bamboo-size` and `--bamboo-script-scale`, size the math wherever it's drawn.
- **Classes and keyframes** are `bamboo-*`, as `.bamboo-mark`, `.bamboo-stack`, `.bamboo-help` and `bamboo-blink`. A plugin's own classes still take its bead type's namespace (ADR 0029).
- **What isn't styling keeps its name**: the words screen readers say ("math input"), the `math-font` command, and the `math-input:` keys user preferences are saved under, which a rename would lose.

`data-readonly` and `data-disabled` keep their names, as HTML's attributes do.

## Considered options

- **A shared `[data-math]`**: rejected as generic, the same reason the old names were.
- **A short prefix, `bb`**: rejected because it doesn't say whose it is.
- **Renaming only the shared scope**, keeping `math-` for the rest: rejected because authors would write two prefixes for one library.
- **Static math also carrying `data-math-input`**, with the field look skipping it: rejected because authors would write "input" for something that isn't one, and code that finds inputs by that attribute would find static math too.
- **Separate attributes for the kind**, `data-bamboo-input` and `data-bamboo-static`: rejected for one attribute whose value says it.

## Consequences

- Stylesheets written for 0.1 stop matching: authors rename `math` to `bamboo` in their selectors and custom properties, and `[data-math-input]` becomes `[data-bamboo]`, or `[data-bamboo="input"]` for a rule only an input should get. Earlier ADRs keep the names they were written with.
- The font stylesheets the package ships are regenerated with the new names, and the `math-font` command writes them.
- A root's kind is read from one attribute: code that finds inputs looks for `[data-bamboo="input"]`.
