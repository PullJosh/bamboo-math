# Research: which LaTeX math is common in practice

Ticket: [#93](https://github.com/PullJosh/math-libraries/issues/93), on the map [#89](https://github.com/PullJosh/math-libraries/issues/89). Feeds [#99](https://github.com/PullJosh/math-libraries/issues/99), "Decide: which LaTeX subset is read and written".

Researched 2026-10-17. Each claim is marked **Confirmed** (read in a primary source, cited) or **Inference** (our reasoning, not stated by a source). **Unverified** marks something the sources don't settle and a manual check should.

## Sources

| Short name        | Source                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **MQ**            | [desmosinc/mathquill](https://github.com/desmosinc/mathquill) at `bb9974a` (2026-08-07), the fork Desmos ships. Files: `src/services/latex.ts`, `src/services/textarea.ts`, `src/commands/math/commands.ts`, `basicSymbols.ts`, `advancedSymbols.ts`. Upstream [mathquill/mathquill](https://github.com/mathquill/mathquill) at `1cbc1c4` (2025-06-02) was checked for the same points and agrees. |
| **ML**            | [arnog/mathlive](https://github.com/arnog/mathlive) at `8d148b4` (2026-10-09). Files: `src/core/parser.ts`, `src/atoms/error.ts`, `src/atoms/leftright.ts`, `src/latex-commands/environments.ts`, `functions.ts`, `src/editor-mathfield/mode-editor.ts`, `mode-editor-math.ts`, `src/formats/parse-math-string.ts`, `test/latex.test.ts`.                                                          |
| **KaTeX**         | [KaTeX/KaTeX](https://github.com/KaTeX/KaTeX) at `cac2561` (2026-10-14), version 0.19.0. Files: `docs/supported.md`, `docs/options.md`, `src/Parser.ts`, `contrib/copy-tex/`.                                                                                                                                                                                                                      |
| **MathJax**       | [mathjax/MathJax-src](https://github.com/mathjax/MathJax-src) at `fb98717` (2026-07-03), version 4.1.3. Files: `components/mjs/input/tex/tex.js`, `ts/input/tex/noundefined/`, `ts/input/tex/base/BaseConfiguration.ts`, `BaseMappings.ts`, `ts/input/tex/ams/AmsMappings.ts`, `ts/input/tex/autoload/AutoloadConfiguration.ts`, `ts/ui/menu/Menu.ts`.                                             |
| **Desmos API**    | [Desmos API v1.11 docs](https://www.desmos.com/api/v1.11/docs/index.html), section "Supported characters".                                                                                                                                                                                                                                                                                         |
| **Desmos graphs** | Saved state of two public Desmos graphs, fetched as JSON: [3zabdb3vgt](https://www.desmos.com/calculator/3zabdb3vgt) and [90iutcrc5f](https://www.desmos.com/calculator/90iutcrc5f). Shows the LaTeX Desmos actually stores.                                                                                                                                                                       |
| **Word**          | Microsoft Support, [Linear format equations using UnicodeMath and LaTeX in Word](https://support.microsoft.com/en-us/office/linear-format-equations-using-unicodemath-and-latex-in-word-2e00618d-b1fd-49d8-8cb4-8d17f25754f8).                                                                                                                                                                     |
| **Docs**          | Google Docs Editors Help, [Insert equations](https://support.google.com/docs/answer/160749).                                                                                                                                                                                                                                                                                                       |

## Answer in brief

- **A small common core is shared by everyone.** `\frac{a}{b}`, `x^{n}` / `x_{n}`, `\sqrt{x}`, `\sqrt[n]{x}`, `\sum_{a}^{b}`, `\int_{a}^{b}`, `\left( … \right)`, Greek letters, `\cdot \times \div \pm \le \ge \ne \infty`, `\sin \cos \tan \log \ln`, `\text{…}` and `\operatorname{…}` are read by all four tools and written by both editors. (Confirmed.)
- **The grids split the field.** MathQuill (so Desmos) has **no matrix and no `\begin…\end` at all**. MathLive, KaTeX and MathJax read `matrix`/`pmatrix`/`bmatrix`/…, `cases`, `array`, `aligned`. Desmos writes piecewise functions its own way, `\left\{x<0:-x,x\ge0:x\right\}`, with the condition first. Word reads `\matrix{…}` but rejects `\begin`/`\end`. (Confirmed.)
- **Spellings vary within one bead type**, so a reader needs aliases: `\dfrac`/`\tfrac`/`\cfrac`/`{a\over b}`/braceless `\frac12` for fraction; `\le`/`\leq`; `\ne`/`\neq`; `^\circ`/`\degree`; `\lim_{x\to a}`/`\lim\limits_{x\to a}`; `\int\limits`; `cases`/`dcases`/`array` for piecewise. Writers differ too: MathQuill writes `\frac` for all fraction spellings, while MathLive keeps the original command. (Confirmed.)
- **Unknown commands are handled in two opposite ways.** MathQuill rejects the **whole** string: setting it empties the field, and pasting it inserts nothing. KaTeX's default throws for the whole expression too. MathLive, KaTeX with `throwOnError: false`, and MathJax's default config keep going: the unknown `\foo` is shown as red text and the rest renders. (Confirmed.)
- **Copying math out of pages gives LaTeX only when the page opts in.** MathQuill and MathLive put LaTeX on the clipboard. MathLive wraps it as `$$ … $$` in `text/plain` and also puts bare LaTeX in `application/x-latex`. KaTeX gives `$…$` / `$$…$$` only with its `copy-tex` extension. MathJax offers the TeX source from its right-click menu ("Copy to Clipboard → Original Form"), without delimiters. Google Docs and Word don't document a LaTeX copy-out. (Confirmed where cited; Docs and Word clipboard contents are unverified.)
- **Delimiters matter for paste.** MathLive strips `\[…\]`, `\(…\)`, `$$…$$`, `$…$` and `\begin{equation}…` from pasted text. MathQuill (by default) does not, so `$x^2$` from a KaTeX page fails to paste into MathQuill. (Confirmed.)

## 1. What each tool reads and writes

### 1.1 MathQuill (Desmos)

- **Reads:** a fixed table of commands, `LatexCmds`, about 490 names (MQ `commands.ts`, `basicSymbols.ts`, `advancedSymbols.ts`). It covers `\frac \dfrac \cfrac` (and `\over`, but as a prefix command like `\frac`, not TeX's infix `{a\over b}`), `\sqrt`, `\sqrt[n]{}`, `\nthroot`, `\cbrt`, `^ _`, `\sum \prod \coprod \int`, `\left…\right` with `( [ \{ | \langle \lVert` only, `\binom`, `\text`, `\operatorname`, `\mathrm \mathit \mathbf \mathbb`, `\overline \overrightarrow \vec \hat \bar \dot \underline`, Greek, relations, `\to`, `\infty`, `\degree`, `\angle`, `\triangle`, `\perp`, `\parallel`, `\cdots \ldots \dots`, `\quad \qquad \ \,` . (Confirmed.)
- **Not read:** `\begin` (no environments of any kind, so no matrix, cases or align), `\tfrac`, `\displaystyle`, `\limits`, `\left.`/`\right.`, `\;`, `\!` (the spacing commands are commented out). (Confirmed: no `LatexCmds` entry for each.)
- **Operator names** such as `\sin`, `\log`, `\lim` are read as **plain letters** that MathQuill un-italicizes (`OperatorName.parser` in `basicSymbols.ts`). So `\lim_{x\to0}` becomes the letters l, i, m plus a subscript. There is no limit structure. (Confirmed.)
- **Writes:** `\frac{a}{b}` for every fraction spelling (`ctrlSeq = '\\frac'`). `\sqrt{x}` and `\sqrt[n]{x}`. Scripts as `_{…}^{…}`, subscript first, always braced. An empty script writes `_{ }` with a space. Sums and integrals as `\sum_{…}^{…}` and `\int_{…}^{…}`. Brackets as `\left(…\right)`. `\le`, `\ge` and `\ne` in their short forms. `cleanLatex` drops spaces after a command when no letter follows. (Confirmed.)
- **Copy:** the selection's LaTeX is written into the hidden textarea, so `text/plain` holds bare LaTeX (`setTextareaSelection` in `textarea.ts`). The `statelessClipboard` option wraps it as `$…$`. (Confirmed.)
- **Paste:** `paste(text)` calls `writeLatex(text)` (`textarea.ts`). Pasted text is always parsed as LaTeX. (Confirmed.)

### 1.2 Desmos

- The Desmos API docs say "Desmos uses LaTeX for passing expressions back and forth". Built-ins listed are `+ - * / ^`, `e`, `\pi`, trig and inverse trig (`\sin(x)`, `\sin \space x`, `\sin^{-1}(x)`, `\sin^2(x)`), `\ln`, `\log`, `\log_a(b)`, `\sqrt{x}`. Division "is always represented in fraction notation", and the list is "not exhaustive". (Confirmed, Desmos API.)
- **Stored LaTeX, piecewise:** `f\left(x\right)=\left\{x\le-1:-4,-1<x\le3:x^{2}+2,x>3:4x-1\right\}` and `y=\left\{x<-1:3-\frac{1}{\left(x+1\right)^2}\right\}`. The condition comes first, then `:`, then the value. Pieces are separated by `,`, the whole is wrapped in `\left\{…\right\}`, and it stays on one line. Parentheses are always `\left(…\right)`. Both `^2` and `^{2}` occur. (Confirmed, Desmos graphs.)
- Desmos's MathQuill has no matrix structure (above). Its API docs don't describe matrix LaTeX. Desmos has no limit structure. (Confirmed for MathQuill; Desmos matrix LaTeX elsewhere is unverified.)

### 1.3 MathLive

- **Reads:** a full TeX-like parser. Environments: `matrix pmatrix bmatrix Bmatrix vmatrix Vmatrix` (plus starred), `smallmatrix`, `array`, `cases dcases rcases`, `aligned gathered split multline`, and `align equation gather` as root environments (`environments.ts`). Fractions: `\frac \dfrac \tfrac \cfrac \binom` and the infix `\over` (`functions.ts`; `test/latex.test.ts` has `a\over b` → `\frac{a}{b}`). `\lim` is defined with over-under limits (`functions.ts`). (Confirmed.)
- **Braceless arguments:** `\frac12`, `\frac357` (→ `\frac{3}{5}7`) and `\sqrt3^2` are read (`test/latex.test.ts`). (Confirmed.)
- **Writes:** keeps the command it read, so `\dfrac` stays `\dfrac`. A fraction of two single digits is written braceless, `\frac34`, even though a comment beside the code says it switched to `\frac{3}{4}`; the code wins. Single-digit scripts are written without braces (`^0`, `_1`); letters and longer scripts keep them (`_{n}`, `^{10}`). Brackets keep their variant: `\left(…\right)` if read that way, plain `(…)` otherwise (`leftright.ts`). Empty slots are `\placeholder{}`. (Confirmed.)
- **Copy:** `text/plain` gets `$$ <latex> $$` unless the LaTeX already has a mode-shift wrapper. `application/x-latex` gets the bare LaTeX, and `application/json+mathlive` gets the atoms (`mode-editor.ts`). (Confirmed.)
- **Paste:** in order, MathLive tries its own atoms, MathJSON, `application/x-latex`, then `text/plain`. It strips `\[ \]`, `\( \)`, `$$ $$`, `$ $`, `\begin{math}`, `\begin{displaymath}`, `\begin{equation}` and `\begin{equation*}` (`MODE_SHIFT_COMMANDS`). It treats text containing `\` as LaTeX and text in backticks as ASCIIMath (`parse-math-string.ts`). (Confirmed.)

### 1.4 KaTeX (pages)

- **Reads:** the documented list in `docs/supported.md`. Environments: `matrix pmatrix bmatrix Bmatrix vmatrix Vmatrix` (and starred), `smallmatrix`, `array`, `cases rcases dcases drcases`, `aligned gathered alignedat`, plus display-only `align gather equation alignat CD`. Fractions: `\frac \tfrac \dfrac \cfrac \genfrac`, `{a\over b}`, `\binom`. Operators: `\lim \liminf \limsup \max \min \sup \inf \det \gcd \Pr`, which "can take `\limits`". `\sqrt{x}` and `\sqrt[3]{x}`. `\degree` is supported. (Confirmed.)
- **Page markup:** by default (`output: htmlAndMathml`) the page holds MathML whose `<annotation>` is the TeX source, beside the visual HTML (`docs/options.md`, `contrib/copy-tex/katex2tex.ts`). (Confirmed.)
- **Copy:** only with the separately loaded `copy-tex` extension. It then replaces each formula in `text/plain` with its TeX source wrapped in `$…$` (inline) or `$$…$$` (display), widening a partial selection to the whole formula (`contrib/copy-tex/README.md`). Without it, a plain copy picks up the selected page text. That text includes the visually hidden MathML, so expect duplicated, unstructured characters. (Confirmed for copy-tex; the without-copy-tex result is an inference.)

### 1.5 MathJax (pages)

- **Default TeX input loads** `base ams newcommand textmacros noundefined require autoload configmacros` (`components/mjs/input/tex/tex.js`). Everything else, such as `gensymb` for `\degree` or `cases` for `numcases`, is off. `autoload` only covers the macros it lists, for example `\cancel`, `\color`, `\bbox`, `\ce` and `\bra`, and not `\degree`. (Confirmed.)
- **Reads:** AMS environments `matrix pmatrix bmatrix Bmatrix vmatrix Vmatrix cases`, `align gather multline alignat aligned gathered split` and so on, plus `\frac \tfrac \dfrac \cfrac \genfrac \binom` (`AmsMappings.ts`). Base also has the plain-TeX `\matrix{…}`, `\pmatrix{…}`, `\cases{…}` and `\root n \of x` (`BaseMappings.ts`). (Confirmed.)
- **Copy:** the right-click menu has "Copy to Clipboard → MathML Code / Original Form" (`Menu.ts`). "Original Form" copies the source with no delimiters (`copyOriginal`: `mathItem.math.trim()`). Whether a plain text selection copies anything useful in v4 output is unverified. (Confirmed for the menu.)

### 1.6 Word and Google Docs

- **Word (Microsoft 365)** lets you type equations in LaTeX linear format and says it "supports most of the common LaTeX mathematical keywords". Examples: `\frac{a}{b+c}`, `\sqrt[5]{a^2}`, `\lim\below{n \rightarrow \infty} n`, `\matrix{a & b \\ c & d}`. It states "`\begin{}` and `\end{}` keywords are not supported in Word". (Confirmed, Word.) What Word puts in `text/plain` when an equation is copied is not documented on that page. A Word equation option, "Copy MathML to the clipboard as plain text", is described only by secondary sources. (Unverified.)
- **Google Docs**' equation editor takes `\` plus a symbol name (`\alpha`) and `\` then `^` or `_` for scripts. It doesn't mention LaTeX, `\frac`, matrices or copying (Docs). No primary source says what a copied Docs equation leaves on the clipboard. (Unverified; a manual check should paste a Docs equation into a plain text field.)

## 2. How each handles a command it doesn't know

| Tool                                 | Unknown `\foo`                                                                                                                 | Unknown environment                                                                 | Source                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| MathQuill / Desmos                   | Whole parse fails (`fail('unknown command: \\foo')`). `latex(s)` **empties the field**, and paste inserts **nothing**.         | Same (`\begin` is itself unknown).                                                  | MQ `latex.ts` `controlSequence`, `renderLatexMathFromScratch`; `math.ts` `writeLatex`     |
| MathLive                             | Kept as an `ErrorAtom` with `verbatimLatex = '\foo'`, drawn with the `ML__error` class, and parsing continues. It round-trips. | Error reported and the environment is dropped (`scanEnvironment` returns `null`).   | ML `parser.ts`, `atoms/error.ts`                                                          |
| KaTeX (default `throwOnError: true`) | `ParseError` for the **whole** expression.                                                                                     | Same.                                                                               | KaTeX `Parser.ts`, `docs/options.md`                                                      |
| KaTeX (`throwOnError: false`)        | That command is drawn as text in `errorColor` (`#cc0000`), and the rest renders.                                               | Whole source drawn in `errorColor`.                                                 | `docs/options.md`                                                                         |
| MathJax (default config)             | `noundefined`: drawn as red `\foo` text (an `mtext`), and the rest renders.                                                    | `UnknownEnv` error: the whole expression becomes an error node showing the message. | `noundefined/NoUndefinedConfiguration.ts`, `BaseConfiguration.ts`, `tex.ts` `formatError` |

**Inference:** two models exist. MathQuill's all-or-nothing keeps the editor's tree pure but silently loses a paste. MathLive's verbatim error atom keeps the user's text and round-trips it. For us the second maps naturally onto beads only if there is a bead that holds unparsed LaTeX. Otherwise the choice is between falling back to `char` beads spelling out `\foo` and rejecting. That is #99's call.

## 3. Common spellings per built-in bead type

"Read by" lists who parses the spelling (MQ = MathQuill/Desmos, ML = MathLive, K = KaTeX, MJ = MathJax, W = Word). "Written by" lists the editors that produce it. All Confirmed from the sources above unless marked.

### `char`

- Letters, digits and `+ - = < > ( ) [ ] , . / ! ' |` as themselves. Read by all.
- **Commands that are one character:** Greek (`\alpha`, `\pi`, `\theta`, …), `\cdot` ⋅, `\times` ×, `\div` ÷, `\pm` ±, `\mp`, `\le`/`\leq` ≤, `\ge`/`\geq` ≥, `\ne`/`\neq` ≠, `\approx`, `\sim`, `\infty`, `\to`/`\rightarrow`, `\angle`, `\triangle`, `\perp`, `\parallel`, `\circ`, `\%`, `\{ \}`, `\cdots \ldots \dots`, `\mid`, `\prime`. Read by MQ, ML, K and MJ. MQ writes the short forms (`\le`, `\ge`, `\ne`).
- **Degrees:** `^\circ` (a superscript holding ∘) is read everywhere. `\degree` works in MQ, ML and K, but **not in MathJax's default config**, which shows it as red text. (Inference: write `^{\circ}` or the character `°`, and read all three.)
- **Brackets:** `\left( … \right)` and plain `( … )` mean the same characters. Desmos always writes `\left(`. ML keeps whichever it read. Absolute value is `|x|`, `\left|x\right|` or `\lvert x\rvert` (`\lvert` is not in MQ).
- **Function names:** `\sin \cos \tan \log \ln \exp \min \max \gcd …` and `\operatorname{lcm}` become letters (MQ does exactly this). (Inference: since beads keep no style, they read as `char` beads, and the writer re-detects names to emit `\sin`, like MQ's `autoOperatorNames`.)
- **Style-only commands with no bead meaning** (Inference: drop on read): `\displaystyle`, `\textstyle`, `\limits`/`\nolimits`, spacing `\, \: \; \! \quad \qquad \ `, `\left.`/`\right.`, `\mathrm{…}`/`\mathit{…}`/`\mathbf{…}` (keep the content), `\text{…}` (keep the content as characters, including spaces).

### `fraction`

- `\frac{a}{b}`: read by all, written by MQ, ML and W.
- `\dfrac{a}{b}`, `\tfrac{a}{b}` (not MQ), `\cfrac{a}{b}`: read by ML, K and MJ. MQ reads `\dfrac` and `\cfrac` but writes `\frac`.
- `{a \over b}`: read by ML, K and MJ (TeX infix). MQ defines `\over` only as a prefix alias of `\frac` (`commands.ts`), so the infix form does not parse there.
- Braceless `\frac12`, `\frac ab`: read by ML (and TeX-based K and MJ, inference); **written by ML** for two single digits.
- `a/b` is a slash, so `char` beads, not a fraction. Desmos's docs say its division "is always represented in fraction notation".

### `subsup`

- `x^2`, `x^{12}`, `x_1`, `x_{12}`, `x_1^2`, `x^2_1`: read by all, in either order.
- Writers: MQ always braces, sub first (`_{1}^{2}`). ML leaves single digits bare (`^2`) and braces the rest. Desmos states contain both `^2` and `^{2}`.
- Scripts with no base: `{}^{2}` (ML tests use `{}_8`, `{}^8`). (Inference: the bead "applies to what comes before", so a leading script has an empty base.)
- `f'` and `f''` (primes) are `'` characters in MQ (`LatexCmds["'"]`), not scripts.

### `radical`

- `\sqrt{x}` and `\sqrt[n]{x}`: read by all, written by MQ and ML. Word example: `\sqrt[5]{a^2}`.
- `\nthroot{n}{x}` and `\cbrt{x}`: MQ only (non-standard).
- `\root n \of {x}`: MJ base (plain TeX), not KaTeX.

### `matrix` (drawn with square brackets)

- `\begin{bmatrix} a & b \\ c & d \end{bmatrix}` is the exact match. Also seen: `pmatrix` (parentheses), `matrix` (no brackets, often inside `\left[ … \right]`), `vmatrix` (determinant), and `\left[\begin{array}{cc} … \end{array}\right]`. Read by ML, K and MJ. **Not by MQ/Desmos.**
- `\matrix{a & b \\ c & d}`: Word, and plain TeX in MJ.
- Row separator `\\`, cell separator `&`, everywhere.

### `sum`

- `\sum_{i=1}^{n}` (order free): read by all, written by MQ (`\sum_{…}^{…}`) and ML.
- `\sum\limits_{…}^{…}` and `\displaystyle\sum`: K, MJ and ML. Not MQ (`\limits` and `\displaystyle` are unknown there).
- The summand comes after the bead in LaTeX too, matching the bead.

### `integral`

- `\int_{a}^{b} f(x)\,dx`: read by all, written by MQ (`\int_{…}^{…}`) and ML.
- `\int\limits_{a}^{b}` puts the limits above and below, which is how our bead draws them. Read by K, MJ and ML, not MQ. (Inference: common LaTeX writes `\int_a^b` with side limits. A writer that wants a faithful round trip with MQ should write `\int_{a}^{b}`.)
- `dx` spellings: `dx`, `\,dx`, `\mathrm{d}x`, `\,\mathrm{d}x`. (Inference: all become `char` beads after dropping spacing and style.)
- `\iint`, `\oint` etc. have no bead type.

### `limit`

- `\lim_{x \to a}`: read by all. **In MQ it is letters plus a subscript, not a limit.** ML, K and MJ treat `\lim` as an operator with limits below in display style. ML writes `\lim_{…}`.
- `\lim\limits_{x\to a}`: K, MJ and ML. `\displaystyle\lim_{…}`: the same three.
- Word: `\lim\below{n \rightarrow \infty}`.
- `\to` vs `\rightarrow`: both common, both read everywhere checked.
- (Inference: the bead's optional `upper` slot has no common LaTeX spelling. `\lim^{…}_{…}` parses in TeX tools but is rare.)

### `piecewise`

- `f(x) = \begin{cases} x^2 & x < 0 \\ x & x \ge 0 \end{cases}`: ML, K and MJ (`cases`; ML and K also have `dcases` and `rcases`). The separator conventions match the bead's `separator` property. KaTeX's own docs example is `a &\text{if } b \\ c &\text{if } d`. A comma before `&` (`x^2, & x<0`) and a bare `&` are also seen. (Confirmed for the example; the comma form is an inference from common practice.)
- `\left\{ \begin{array}{ll} … \end{array} \right.`: ML, K and MJ.
- `\cases{…}`: MJ (plain TeX).
- **Desmos:** `\left\{x<0:-x,x\ge0:x\right\}`. The **condition comes first**, then a colon, then the value. Pieces are separated by commas, all on one line. A final piece may have no condition. MQ reads it as a bracket with `:` and `,` characters, not as a structure. (Confirmed.)
- **Not readable in MQ/Desmos** as `cases`.

### `system`

- No dedicated environment. Seen as `\begin{cases} 2x+y=3 \\ x-y=1 \end{cases}`, `\left\{\begin{array}{l} … \end{array}\right.`, `\begin{aligned} 2x+y&=3 \\ x-y&=1 \end{aligned}` (often inside `\left\{ … \right.`), and `\begin{gathered}`. Read by ML, K and MJ, not MQ.
- (Inference) **`cases` is ambiguous between `system` and `piecewise`.** The `&` is the main signal: one `&` per row followed by a condition suggests piecewise, while no `&`, or `&` before a relation (`&=`), suggests system. #99 needs a rule for this.

## 4. Implications for #99 (inference)

- A **portable writer subset** that every tool checked can read: `\frac{}{}`, `^{}`/`_{}`, `\sqrt{}`/`\sqrt[]{}`, `\sum_{}^{}`, `\int_{}^{}`, `\lim_{}`, `\left(\right)`, Greek and the relation and operator commands above, `\text{}`. For matrix, piecewise and system there is **no** form MathQuill/Desmos can read. The choice is between TeX-standard environments (`bmatrix`, `cases`) and Desmos's own `\left\{c:v,…\right\}` for piecewise.
- A **reader** needs aliases more than breadth: the `\frac` family, `\over`, braceless arguments, `\leq`/`\le`, `\degree`/`^\circ`, `\limits`, `\displaystyle`, spacing, `\left.`, `\mathrm{d}`, `\text{}`, and the mode-shift wrappers `$…$`, `$$…$$`, `\(…\)`, `\[…\]` that KaTeX's copy-tex and MathLive put on the clipboard.
- **Unknown commands:** choose between MathQuill-style whole rejection and MathLive-style verbatim keeping (section 2).
- **Fixtures:** the Desmos piecewise strings in 1.2, MathLive's `test/latex.test.ts` argument cases, and KaTeX's `cases` example are real-world inputs a parser test could use.

## Not settled here

- What `text/plain` holds when an equation is copied from Google Docs, and from Word with default options. Check by hand.
- How Desmos's matrix calculator writes matrices, if it writes LaTeX at all.
- How often each spelling occurs in real K-12 material. No corpus was counted; "common" here means "supported by the major tools and shown in their docs".
