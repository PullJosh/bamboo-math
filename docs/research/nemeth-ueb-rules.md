# Research: Nemeth and UEB rules for the built-in bead types

Ticket: [#80](https://github.com/PullJosh/bamboo-math/issues/80), on the map [#64](https://github.com/PullJosh/bamboo-math/issues/64). Feeds [#78](https://github.com/PullJosh/bamboo-math/issues/78), "Decide: how braille display users read and move through the input". Follows [#67](https://github.com/PullJosh/bamboo-math/issues/67) (findings on `research/braille-output`), which concluded we likely need our own translator from beads to braille, with a two-way map between positions and cells.

Researched 2026-10-11. Each claim is marked **Confirmed** (read in a primary source, cited) or **Inference** (our reasoning, not stated by a source).

## Sources

| Short name  | Source                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Nemeth**  | BANA, [_The Nemeth Braille Code for Mathematics and Science Notation 2022_](https://www.brailleauthority.org/sites/default/files/2024-02/Nemeth_2022.pdf). Its foreword says it incorporates and replaces the 1972 revision, the 2007–2015 updates and the _Guidance for Transcription Using the Nemeth Code within UEB Contexts_ (2018), "None of these now exists as a separate document." Cited by rule or example number. |
| **GTM**     | ICEB, [_Unified English Braille Guidelines for Technical Material_](https://iceb.org/wp-content/uploads/2025/02/guidelines_for_technical_material_2014.pdf) (2008, updated August 2014), the current UEB technical guidelines listed on [iceb.org/ueb.html](https://iceb.org/ueb.html). Cited by section.                                                                                                                     |
| **MathCAT** | [NSoiffer/MathCAT](https://github.com/NSoiffer/MathCAT) at commit `85c89a3` (2026-10-07): `Rules/Braille/Nemeth/Nemeth_Rules.yaml`, `Rules/Braille/UEB/UEB_Rules.yaml`, their `unicode.yaml` files and `src/braille.rs`.                                                                                                                                                                                                      |
| **SRE**     | [Speech Rule Engine](https://github.com/Speech-Rule-Engine/speech-rule-engine) `mathmaps/nemeth/rules/nemeth_actions.json`.                                                                                                                                                                                                                                                                                                   |
| **Abraham** | Desmos's translator (see #67), used **only as a cross-check** of our examples by running the publicly served `abraham.min.js` 1.0.3 on equivalent LaTeX. It is not a standard, and where it disagrees with BANA or ICEB, they win.                                                                                                                                                                                            |

Not read in full: the _Rules of Unified English Braille_ 2024 and ICEB's new GTM section 1.7 on grade 1 indicators (approved July 2025). Both matter only for the grade 1 indicator question in 2.3.

## Answer in brief

- **Almost everything comes from structure.** For every built-in bead type except `matrix`, `piecewise` and `system`, both codes have a standard linear form whose indicators can be emitted from the bead, its slots and its nesting alone. Nemeth's complex-fraction and radical-order prefixes, and its compound level indicators (`^^`, `^;`), are computed from nesting depth. UEB's simple-numeric vs general fraction choice is a check on the characters in the slots. (Confirmed rules, inference that beads suffice.)
- **Some rules need a look at neighboring characters, but no parsing.** These include the numeric indicator, spaces around comparison signs (Nemeth), the Nemeth numeric-subscript shortcut (`x1`), mixed numbers, UEB grade 1 indicators, and the UEB rule that decides when a script needs grouping indicators. Each is a lexical check on the surrounding cells or characters. (Inference.)
- **Two things need recognition we don't have.** One is function names typed as letters: Nemeth needs a space after `sin` or `log` and gives them special subscript and level rules. The other is telling an integral's limits written as scripts from limits written above and below. We draw them above and below, so the modified-expression form applies. (Inference.)
- **Grids have no single-line standard in either code.** Nemeth (Rule 25.8–25.10) and UEB (GTM 15) both write matrices, systems and piecewise functions spatially, one row per braille line, with enlarged grouping symbols. The only single-line convention found is MathCAT's. For Nemeth it separates rows with a space and then `⣍` (dots 1-3-4-7-8, an 8-dot cell), a symbol a small group of Nemeth readers chose in [MathCAT#43](https://github.com/NSoiffer/MathCAT/issues/43). For UEB it wraps each row in enlarged brackets and separates rows with `⠸` and a space. Abraham does not support grids at all. (Confirmed.) We will have to pick or invent one, and it should be **provisional** until braille readers test it.
- **Caret mapping.** Every bead's output splits into its own cells (opening, separator and closing indicators) and its slots' cells. That gives a clean map from positions to cells. Some cells belong to no bead and must be assigned by rule: numeric indicators, inserted spaces, baseline or level restatements after a script, grouping indicators, and placeholders for empty slots. See section 4. (Inference.)

## 1. The built-in bead types

From `packages/strands/src/bead-types.ts` and how `packages/input/src/dom/renderers.ts` draws them, which matters because both codes transcribe what print shows:

| Bead type   | Slots                                                                                 | Drawn as                                                                          |
| ----------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `char`      | none; property `value` (one character)                                                | the character                                                                     |
| `fraction`  | `numerator`, `denominator`                                                            | stacked, horizontal fraction line                                                 |
| `subsup`    | optional `sup`, optional `sub`; applies to what comes before                          | right superscript and/or subscript                                                |
| `radical`   | optional `index`, `radicand`                                                          | radical sign with vinculum, index above left                                      |
| `matrix`    | grid `cells` of `entry` slots                                                         | grid between **square brackets**                                                  |
| `sum`       | optional `upper`, optional `lower`                                                    | ∑ with limits **directly above and below**; the summand is _after_ the bead       |
| `integral`  | optional `upper`, optional `lower`                                                    | ∫ with limits **directly above and below**; integrand and `dx` are after the bead |
| `limit`     | optional `upper`, optional `lower`                                                    | "lim" with the approach **directly below**                                        |
| `piecewise` | slot array `cases`, each `value` + `condition`; property `separator` (`, ; space if`) | left brace, one case per line                                                     |
| `system`    | slot array `equations`, each `equation`                                               | left brace, one equation per line                                                 |

## 2. Shared background

### 2.1 Braille ASCII and the two digit forms

- **Confirmed:** Nemeth digits are the "dropped" lower-cell forms: 1 = `⠂`, 2 = `⠆` … 0 = `⠴` (Nemeth Rule 3). In North American Braille ASCII those are simply the characters `1`…`0`.
- **Confirmed:** UEB digits are the letters a–j after the numeric indicator `⠼` (`#`), so 12 = `#ab` (GTM 2.1).
- In this document, Braille ASCII is written lowercase, as BANA's SimBraille examples are. Braille ASCII uses `^` and `~`, and `@` and `` ` ``, for the same six-dot cells (dots 4-5 and dot 4). The extracted BANA text uses `~` for the superscript indicator. Here it is written `^`, which is the same cell, `⠘`.

### 2.2 Spacing and the numeric indicator

- **Confirmed (Nemeth 21, 21.13; examples 21-26, 15-3):** comparison signs (`=` is `.k` ⠨⠅, `>` is `.1` ⠨⠂, `<` is `"k` ⠐⠅, the contracted right arrow is `$o` ⠫⠕) are spaced on both sides. Operation signs (`+` is `+` ⠬, minus is `-` ⠤) are unspaced.
- **Confirmed (Nemeth 3.3.1, 3.4.1):** the numeric indicator `#` goes before a numeral at the start of a line or after a space, and after a minus sign that is itself at the start of a line or after a space. It is not used after another symbol, letter or indicator: `x+3`, `x^2`, `?3/x#`. So `x+1=5` is `x+1 .k #5`.
- **Confirmed (GTM 1.1.2, 3):** in UEB, spacing around operation and comparison signs is a transcriber's choice made once per work. Signs carry a dot-5 prefix: `+` is `"6` ⠐⠖, `−` is `"-` ⠐⠤, `=` is `"7` ⠐⠶. The numeric indicator starts every number.
- **Inference:** both are lexical decisions about adjacent cells, not structure.

### 2.3 UEB grade 1 indicators

- **Confirmed (GTM 1.7, 7.2, 8.1, 11.3):** UEB's superscript `9` (⠔), subscript `5` (⠢), radical `%` and `+`, general fraction `(` and `)`, and the integral `!` all have grade 2 meanings. Outside a grade 1 passage they need the grade 1 indicator `;` (⠰), the grade 1 word indicator `;;`, or a passage opened with `;;;` and closed with `;'`. GTM examples show all three choices.
- **Confirmed (GTM 6.2, Abraham):** a letter a–j right after a number always needs `;` to end numeric mode: `2a` is `#b;a`.
- **Confirmed (Abraham cross-check):** Abraham's UEB output contains no grade 1 indicators except that one, so it behaves as if the whole field were a grade 1 passage.
- **Inference:** the simplest correct choice for a math-only field is to treat its whole contents as one grade 1 passage, as Desmos does, either implied or with a single `;;;` at the start. Placing indicators symbol by symbol would follow GTM 1.7, which is long, context-dependent and was just revised in 2025. The UEB examples below are written as if in a grade 1 passage.

### 2.4 Code switch indicators

- **Confirmed (Nemeth 4, every example):** Nemeth inside UEB text is opened with `_%` (⠸⠩) and closed with `_:` (⠸⠱).
- **Inference:** a field that holds only math does not need them, just as Desmos's braille field has none. If the field ever mixes in text, it will.

### 2.5 Empty slots

- **Confirmed (Nemeth 11.1.1):** a blank or question mark used for omitted material in a linear expression is written with the general omission symbol `=` (⠿): `(5, =)`.
- **Confirmed (GTM 3.6):** UEB shows an omission in the form print uses. Options include an empty square `$#d` (⠫⠼⠙), a visible space `+` (⠬), a long dash `",-` or an underscore `.-`.
- **Inference:** Nemeth `=` is the natural placeholder for an empty slot. In UEB the square fits best, because our input draws empty slots as boxes and because `+` is also UEB's radical terminator. MathCAT writes a braille space for an empty `mtd` or `mrow`, which is invisible on a display and so worse for editing.

## 3. Each bead type in Nemeth and UEB

Each example gives Braille ASCII, then Unicode braille. ⠀ (U+2800) is a braille space. Examples are labeled with the source they come from or the rule they are built from. "(built)" means we composed the example by applying the cited rules. Where Abraham produced the same cells, that is noted.

### 3.1 `char`

| Print        | Nemeth                | UEB                   | Source                                        |
| ------------ | --------------------- | --------------------- | --------------------------------------------- |
| x + 1 = 5    | `x+1 .k #5` ⠭⠬⠂⠀⠨⠅⠀⠼⠢ | `x"6#a"7#e` ⠭⠐⠖⠼⠁⠐⠶⠼⠑ | Nemeth 3.3.1, 21; GTM 3 (built; Abraham same) |
| 12           | `#12` ⠼⠂⠆             | `#ab` ⠼⠁⠃             | Nemeth 3; GTM 2.1                             |
| 2a           | `#2a` ⠼⠆⠁             | `#b;a` ⠼⠃⠰⠁           | GTM 1.7 (Abraham same)                        |
| y = −2       | `y .k -#2` ⠽⠀⠨⠅⠀⠤⠼⠆   | `y"7"-#b` ⠽⠐⠶⠐⠤⠼⠃     | Nemeth 3.3.1 ex 3-11; GTM 3.4 (Abraham same)  |
| x > 0, x < 0 | `x .1 #0`, `x "k #0`  | `x @> #j`, `x @< #j`  | Nemeth 26-62; GTM 15.7                        |

- **Structure alone:** one char maps to one symbol from a lookup table (letters, digits, operators, Greek letters with Nemeth `.` or UEB `.` prefix, capitals with `,`).
- **Needs neighbors (lexical):** the numeric indicator, Nemeth's spaces around comparison signs, UEB's `;` before a–j after digits, and Nemeth's multipurpose indicator `"` in the cases Rule 24 lists.
- **Needs recognition:** function names typed as letters. Nemeth Rule 18 needs a space after an abbreviated function name (`sin x`, `⠎⠊⠝⠀⠭`) and treats it specially for numeric subscripts (14.6c) and for keeping the level (14.8.4). GTM 9.3 also spaces function names. Nemeth's English-letter indicator for single letters "standing alone" (6.3, 6.4) is also lexical; it is rarely needed in pure expressions (`x .k y` in example 21-26 has none). This is the same "known names" heuristic the map already lists for speech.

### 3.2 `fraction`

| Print                  | Nemeth                      | UEB                       | Source                                                        |
| ---------------------- | --------------------------- | ------------------------- | ------------------------------------------------------------- |
| 1/2 (stacked)          | `?1/2#` ⠹⠂⠌⠆⠼               | `#a/b` ⠼⠁⠌⠃               | Nemeth 13-1; GTM 6.1 (Abraham same)                           |
| (x+1)/2                | `?x+1/2#` ⠹⠭⠬⠂⠌⠆⠼           | `(x"6#a./#b)` ⠷⠭⠐⠖⠼⠁⠨⠌⠼⠃⠾ | Nemeth 13-3; GTM 6.4 (Abraham same)                           |
| x²/2                   | `?x^2"/2#` ⠹⠭⠘⠆⠐⠌⠆⠼         | `(x9#b./#b)` ⠷⠭⠔⠼⠃⠨⠌⠼⠃⠾   | Nemeth 14.9.1; GTM 7.3 (Abraham same)                         |
| (1/2)/3                | `,??1/2#,/3,#` ⠠⠹⠹⠂⠌⠆⠼⠠⠌⠒⠠⠼ | `(#a/b./#c)` ⠷⠼⠁⠌⠃⠨⠌⠼⠉⠾   | Nemeth 13-23; GTM 6.4 (Abraham same)                          |
| 3½                     | `#3_?1/2_#` ⠼⠒⠸⠹⠂⠌⠆⠸⠼       | `#c#a/b` ⠼⠉⠼⠁⠌⠃           | Nemeth 13-18; GTM 6.2 (Abraham differs for Nemeth, see below) |
| empty numerator over 2 | `?=/2#` ⠹⠿⠌⠆⠼               | `($#d:./#b)` ⠷⠫⠼⠙⠱⠨⠌⠼⠃⠾   | 2.5, GTM 14.1.2 (built)                                       |

**Nemeth (Rule 13), confirmed:**

- A simple fraction is `?` (⠹) numerator `/` (⠌) denominator `#` (⠼).
- A complex fraction, one whose numerator or denominator holds a simple fraction, puts one `,` (⠠) before each of the three indicators: `,?` `,/` `,#`. A hypercomplex fraction puts two: `,,?` and so on.
- Fractions at the superscript or subscript level do not count toward this (13.1, 13.5).
- The fractional part of a mixed number is `_?` … `_#` (⠸⠹ … ⠸⠼).
- Closing indicators must be at the same level as the opening ones, so a script that ends a numerator is closed with a baseline indicator `"` before the `/` (14.9.1).

**UEB (GTM 6), confirmed:**

- If both parts are only digits, decimal points, commas or separator spaces, write a numeric fraction with `/` (⠌) inside one numeric mode: `#a/b`.
- Otherwise, use the general fraction indicators: open `(` (⠷), line `./` (⠨⠌), close `)` (⠾). They nest with no depth marking.

Both codes:

- **Structure alone:** all indicators. Nemeth's complexity order is the depth of fraction nesting that is not inside a script. UEB's choice of numeric fraction is a scan of each slot for non-digit beads.
- **Needs neighbors:** mixed numbers in both codes, when a digit run comes right before a fraction whose slots are digits only. Nemeth 13.4 also excludes any expression containing a letter. Abraham writes Nemeth 3½ as `#3?1/2#`, which disagrees with Nemeth 13-18. Whether a fraction typed right after a whole number should be treated as a mixed number is a judgment call (is "3 ½" a mixed number or 3 times ½?). **Inference:** treat it as a mixed number, matching print appearance, as both codes do.

### 3.3 `subsup`

| Print   | Nemeth          | UEB                   | Source                                                       |
| ------- | --------------- | --------------------- | ------------------------------------------------------------ |
| x²      | `x^2` ⠭⠘⠆       | `x9#b` ⠭⠔⠼⠃           | Nemeth 14-3; GTM 7.3 (Abraham same)                          |
| x² + 1  | `x^2"+1` ⠭⠘⠆⠐⠬⠂ | `x9#b"6#a` ⠭⠔⠼⠃⠐⠖⠼⠁   | Nemeth 14.8.1; GTM 7.3 (Abraham same)                        |
| xⁿ⁺¹    | `x^n+1` ⠭⠘⠝⠬⠂   | `x9<n"6#a>` ⠭⠔⠣⠝⠐⠖⠼⠁⠜ | GTM 7.3 (Abraham same)                                       |
| x₁      | `x1` ⠭⠂         | `x5#a` ⠭⠢⠼⠁           | Nemeth 14-36; GTM 7.2 (Abraham same)                         |
| xₙ      | `x;n` ⠭⠰⠝       | `x5n` ⠭⠢⠝             | Nemeth 14-7 (Abraham same)                                   |
| x_{i,j} | `x;i[j` ⠭⠰⠊⠪⠚   | `x5<i1j>` ⠭⠢⠣⠊⠂⠚⠜     | Nemeth 14.7; GTM 7.1 (Abraham differs for Nemeth, see below) |
| x₁²     | `x1^2` ⠭⠂⠘⠆     | `x5#a9#b` ⠭⠢⠼⠁⠔⠼⠃     | Nemeth 14.6; GTM 7.7 (Abraham same)                          |
| e^(x²)  | `e^x^^2` ⠑⠘⠭⠘⠘⠆ | `e9<x9#b>` ⠑⠔⠣⠭⠔⠼⠃⠜   | Nemeth 14.4.2; GTM 7.4 (Abraham same)                        |
| 2⁻¹     | `#2^-1` ⠼⠆⠘⠤⠂   | `#b9<"-#a>` ⠼⠃⠔⠣⠐⠤⠼⠁⠜ | Nemeth 14-6; GTM 7.5 (Abraham same)                          |

**Nemeth (Rule 14), confirmed:**

- The level indicators are absolute paths from the baseline: superscript `^` (⠘), subscript `;` (⠰), sub-of-super `^;`, super-of-super `^^`, and so on. The baseline indicator is `"` (⠐).
- A level lasts until another level indicator, a space or comparison sign (14.8.3, 14.8.7), punctuation, or a non-numeric comma (14.8.2). So x²+1 needs `"` before the `+`, but x² = 4 does not (`x^2 .k #4`).
- A comma inside a script is the contracted `[` (⠪) (14.7). Abraham writes `⠠⠀` (an ordinary comma and space) there instead.
- Grouping symbols, fraction indicators and radical terminators must be closed at their opening level, which forces a level restatement (14.9.1). An example is `e^>x^^2^+y^^2^]` ⠑⠘⠜⠭⠘⠘⠆⠘⠬⠽⠘⠘⠆⠘⠻.
- For simultaneous scripts the subscript comes first (14.11). Primes come before scripts (14.12).
- The numeric-subscript shortcut (14.6): no subscript indicator, and no return to the baseline, when all of these hold: the subscript is a right, first-order subscript made only of digits, and its base is a letter or an abbreviated function name.

**UEB (GTM 7), confirmed:**

- The superscript `9` (⠔) and subscript `5` (⠢) apply to the next "item": a whole number, a general fraction, a radical, an arrow or shape, an expression in matching ( ) [ ] { }, or anything inside the braille grouping indicators `<` … `>` (⠣ … ⠜) (7.1).
- No baseline indicator is needed, because the scope is the item.
- A superscript that carries its own superscript needs grouping (7.4), and so do negative superscripts (7.5).
- For simultaneous scripts the subscript comes first (7.7).

Both codes:

- **Structure alone:** level paths in Nemeth come from the chain of `subsup` ancestors. Returning to the enclosing level is decided by what follows the `subsup` bead. The UEB grouping decision can be safely over-approximated: group whenever the slot is more than one item. Deciding exactly what is one item takes a scan for a single digit run, a single fraction or radical bead, or one balanced bracket pair, which is lexical. (Inference.)
- **Needs neighbors:** the base of a `subsup` is the bead before it, so the Nemeth numeric-subscript shortcut needs a look at that bead. If it is a letter (or a known function name, which needs recognition), use the shortcut. Otherwise use `;`.
- **Not needed:** neither code marks where the base starts, so no parsing of the base is needed. The braille just follows print order. (Confirmed by the examples, inference that this holds for beads.)

### 3.4 `radical`

| Print   | Nemeth              | UEB                     | Source                                |
| ------- | ------------------- | ----------------------- | ------------------------------------- |
| √x      | `>x]` ⠜⠭⠻           | `%x+` ⠩⠭⠬               | Nemeth 16.1.1; GTM 8.1 (Abraham same) |
| √(x²+1) | `>x^2"+1]` ⠜⠭⠘⠆⠐⠬⠂⠻ | `%x9#b"6#a+` ⠩⠭⠔⠼⠃⠐⠖⠼⠁⠬ | Nemeth 16-3; GTM 8.1 (Abraham same)   |
| ∛x      | `<3>x]` ⠣⠒⠜⠭⠻       | `%9#cx+` ⠩⠔⠼⠉⠭⠬         | Nemeth 16-10; GTM 8.2 (Abraham same)  |
| ⁿ√a     | `<n>a]` ⠣⠝⠜⠁⠻       | `%9na+` ⠩⠔⠝⠁⠬           | Nemeth 16-12; GTM 8.2 (Abraham same)  |
| √√x     | `>.>x.]]` ⠜⠨⠜⠭⠨⠻⠻   | `%%x++` ⠩⠩⠭⠬⠬           | Nemeth 16-16; GTM 8.2 (Abraham same)  |

- **Confirmed (Nemeth 16):** a radical is `>` (⠜), the radicand, then the terminator `]` (⠻). An index is written before it as `<` (⠣) index. Each level of nesting adds an order-of-radical `.` (⠨) before the radical (or before the index indicator) and before its terminator. The terminator is at the radical's level.
- **Confirmed (GTM 8):** open `%` (⠩), close `+` (⠬), no depth marking. The index is written as a superscript right after the opening sign: `%9#c`. Grouping is needed if the index is more than one item (`%9<mn>xy+`).
- **Structure alone:** everything, including the Nemeth order prefixes (the count of `radical` ancestors).

### 3.5 `sum`

| Print                | Nemeth                              | UEB                                 | Source                                                 |
| -------------------- | ----------------------------------- | ----------------------------------- | ------------------------------------------------------ |
| ∑ from i=1 to n of i | `".,s%i .k #1<n]i` ⠐⠨⠠⠎⠩⠊⠀⠨⠅⠀⠼⠂⠣⠝⠻⠊ | `,.s.5<i"7#a>.9ni` ⠠⠨⠎⠨⠢⠣⠊⠐⠶⠼⠁⠜⠨⠔⠝⠊ | Nemeth 15-37, 21-27; GTM 7.9 (Abraham same for Nemeth) |

- **Confirmed (Nemeth 15.2.1, 15.4):** limits drawn directly below and above make a modified expression, built by a five-step rule. The parts are the multipurpose indicator `"` (⠐), the sign, the directly-under indicator `%` (⠩) with the lower limit, the directly-over indicator `<` (⠣) with the upper limit, and the termination indicator `]` (⠻). The lower limit always comes first. The comparison sign inside keeps its spaces, and the numeral after it takes `#` (15-37). Capital sigma is `.,s` (⠨⠠⠎).
- **Confirmed (GTM 7.9):** UEB writes a limit directly below as `.5` (⠨⠢) and one directly above as `.9` (⠨⠔), grouped if more than one item. Capital sigma is `,.s` (⠠⠨⠎); the capital indicator comes first in UEB and second in Nemeth.
- **Confirmed (Abraham):** for UEB, Abraham writes the limits as ordinary sub/superscripts (`⠢`/`⠔`), unlike GTM 7.9's example for limits printed directly below and above.
- **Structure alone:** everything. Either limit can be absent: drop that part, and a sum with no limits is just `.,s` / `,.s`. Neither code marks where the summand ends, so the beads after the `sum` bead are written normally.

### 3.6 `integral`

| Print                          | Nemeth                        | UEB                               | Source                                |
| ------------------------------ | ----------------------------- | --------------------------------- | ------------------------------------- |
| ∫ₐᵇ f(x) dx, limits as scripts | `!;a^b"f(x)dx` ⠮⠰⠁⠘⠃⠐⠋⠷⠭⠾⠙⠭   | `!5a9bf"<x">dx` ⠮⠢⠁⠔⠃⠋⠐⠣⠭⠐⠜⠙⠭     | Nemeth 23-16; GTM 11.5 (Abraham same) |
| same, limits above and below   | `"!%a<b]f(x)dx` ⠐⠮⠩⠁⠣⠃⠻⠋⠷⠭⠾⠙⠭ | `!.5a.9bf"<x">dx` ⠮⠨⠢⠁⠨⠔⠃⠋⠐⠣⠭⠐⠜⠙⠭ | Nemeth 23-17, 23-20; GTM 7.9 (built)  |

- **Confirmed (Nemeth 23.12):** the integral `!` (⠮) is unspaced from what follows. Limits written as scripts use level indicators. Limits written directly above or below use the modified-expression form (23-17: `"!%0<,=]`).
- **Confirmed (GTM 11.5 note):** "In braille it is best to have the integral sign unspaced from the function and treat its limits as subscripts and superscripts."
- **Inference:** we draw the limits above and below, so a strict reading of Nemeth gives the modified form. But the scripts form is what readers meet most often, and it is what GTM recommends and what Abraham does. Since the bead does not say which print form is meant, this is a choice. We recommend the scripts form for both codes, marked **provisional**.

### 3.7 `limit`

| Print          | Nemeth                                  | UEB                                     | Source               |
| -------------- | --------------------------------------- | --------------------------------------- | -------------------- |
| lim (x→0) f(x) | `"lim%x $o #0] f(x)` ⠐⠇⠊⠍⠩⠭⠀⠫⠕⠀⠼⠴⠻⠀⠋⠷⠭⠾ | `lim.5<x\o#j>f"<x">` ⠇⠊⠍⠨⠢⠣⠭⠳⠕⠼⠚⠜⠋⠐⠣⠭⠐⠜ | Nemeth 15-3; GTM 9.6 |

- **Confirmed (Nemeth 15-3):** the five-step modified expression, with "lim" as the expression being modified. The arrow is spaced because it is a comparison sign. After `]` comes a space, because lim is a function name (Rule 18).
- **Confirmed (GTM 9.6):** `lim.5<…>`, no space. The UEB arrow is `\o` (⠳⠕).
- **Confirmed (Abraham):** Abraham writes the approach as a _subscript_ in Nemeth (`⠇⠊⠍⠰⠭⠀⠫⠕⠀⠼⠴`). For UEB it inserts a space before the subscript (`⠇⠊⠍⠀⠢⠣…`). Both differ from the BANA and ICEB examples for a limit printed below.
- **Structure alone:** everything. The `upper` slot has no standard meaning for "lim". If it is present, it would be a directly-over modifier: `<…` before `]` in Nemeth, `.9…` in UEB. (Inference.)

### 3.8 `matrix`

Spatial (standard) forms of a 2 × 2 matrix [[1, 2], [3, 4]] in square brackets:

| Code   | Line 1                    | Line 2                    | Source                                       |
| ------ | ------------------------- | ------------------------- | -------------------------------------------- |
| Nemeth | `@,(#1 #2@,)` ⠈⠠⠷⠼⠂⠀⠼⠆⠈⠠⠾ | `@,(#3 #4@,)` ⠈⠠⠷⠼⠒⠀⠼⠲⠈⠠⠾ | Nemeth 19 (enlarged brackets), 25.8.1, 3.3.3 |
| UEB    | `,.<#a #b,.>` ⠠⠨⠣⠼⠁⠀⠼⠃⠠⠨⠜ | `,.<#c #d,.>` ⠠⠨⠣⠼⠉⠀⠼⠙⠠⠨⠜ | GTM 15.1, 15.2                               |

- **Confirmed (Nemeth 25.8):** each row goes on its own braille line, entries left-justified, with one blank column between columns. Enlarged grouping symbols (normal symbol plus `,`) are repeated on every line. A numeric indicator is required on every number. A blank entry is a short dash. Operation and comparison signs go on the top line.
- **Confirmed (GTM 15.1–15.2):** the same spatial approach. Enlarged grouping symbols are the usual ones preceded by dot 6, placed directly under each other, with one blank column between columns.
- **Confirmed (single-line conventions found):**
  - _MathCAT Nemeth:_ enlarged brackets only at the very start and end. Entries are separated by a space. Rows are separated by a space and then `⣍` (dots 1-3-4-7-8), a symbol chosen after a poll of Nemeth readers reported by brichwin in [MathCAT#43](https://github.com/NSoiffer/MathCAT/issues/43) ("a space before the character and no spaces after"). After `⣍`, numeric indicators are decided as at the start of a line. Built example: `@,(#1 #2 ⣍#3 #4@,)` ⠈⠠⠷⠼⠂⠀⠼⠆⠀⣍⠼⠒⠀⠼⠲⠈⠠⠾.
  - _MathCAT UEB:_ each row is wrapped in enlarged brackets. Rows are separated by `⠸` and then a space. Built example: `,.<#a #b,.>_ ,.<#c #d,.>` ⠠⠨⠣⠼⠁⠀⠼⠃⠠⠨⠜⠸⠀⠠⠨⠣⠼⠉⠀⠼⠙⠠⠨⠜.
  - _SRE:_ lays matrices out spatially (`layout:matrix`, `beginrow`/`endrow`), so it has no single-line form.
  - _Abraham:_ "does not currently support multi-line notations such as matrices" (see #67).
- **Inference:**
  - `⣍` is an 8-dot cell. It cannot appear in 6-dot computer braille, and in Braille ASCII it has no character.
  - A space alone between rows is ambiguous with the space between entries.
  - A single-line grid convention is therefore ours to choose, and it needs testing with braille readers.
  - Candidates: MathCAT's (8-dot only), or a 6-dot separator between rows. Wrapping each row in enlarged brackets, as MathCAT's UEB rule does, works in 6 dots in both codes and echoes the spatial form, so it is the most natural 6-dot option. Mark it **provisional**.
- **Structure alone:** everything. Rows, columns and empty entries come straight from the slot array.

### 3.9 `piecewise`

Spatial (standard) forms of f(x) = { x if x > 0; −x if x < 0 }:

| Code   | Line 1                                | Line 2                                  | Source              |
| ------ | ------------------------------------- | --------------------------------------- | ------------------- |
| Nemeth | `.,(x ,'if x .1 #0` ⠨⠠⠷⠭⠀⠠⠄⠊⠋⠀⠭⠀⠨⠂⠀⠼⠴ | `.,(-x ,'if x "k #0` ⠨⠠⠷⠤⠭⠀⠠⠄⠊⠋⠀⠭⠀⠐⠅⠀⠼⠴ | Nemeth 26-62, 25.10 |
| UEB    | `,_<x if x @> #j` ⠠⠸⠣⠭⠀⠊⠋⠀⠭⠀⠈⠜⠀⠼⠚     | `,_<"-x if x @< #j` ⠠⠸⠣⠐⠤⠭⠀⠊⠋⠀⠭⠀⠈⠣⠀⠼⠚   | GTM 15.7            |

- **Confirmed (Nemeth 26-62, "Piecewise Function"):** each case goes on its own line, starting with the enlarged left brace `.,(` (⠨⠠⠷). A word inside Nemeth gets the one-word switch indicator `,'` (⠠⠄) and is written in UEB: example 26-62 uses `,'=` for "for". The function name and `=` go on the top line.
- **Confirmed (Nemeth 25.10):** for these unified expressions, the numeric indicator is not needed before the first numeral after the left grouping symbol.
- **Confirmed (GTM 15.7):** the enlarged curly brace `,_<` (⠠⠸⠣) begins each line. "if" is written as a word.
- **Inference:**
  - The `separator` property maps to: `,` the comma (Nemeth `,` ⠠ plus a space, UEB `1` ⠂), `;` the semicolon, `space` a braille space, `if` the word (Nemeth `,'if`, UEB `if`).
  - The single-line problem is the same as for `matrix`, with a brace and no closing symbol.
- **Structure alone:** everything except the condition's own contents, which are ordinary beads.

### 3.10 `system`

| Code   | Line 1                      | Line 2                        | Source                     |
| ------ | --------------------------- | ----------------------------- | -------------------------- |
| Nemeth | `.,(x+y .k #4` ⠨⠠⠷⠭⠬⠽⠀⠨⠅⠀⠼⠲ | `.,(2x-y .k #5` ⠨⠠⠷⠆⠭⠤⠽⠀⠨⠅⠀⠼⠢ | Nemeth 25.9, 25.10 (25-79) |
| UEB    | `,_<x"6y"7#d` ⠠⠸⠣⠭⠐⠖⠽⠐⠶⠼⠙   | `,_<#bx"-y"7#e` ⠠⠸⠣⠼⠃⠭⠐⠤⠽⠐⠶⠼⠑ | GTM 15.7                   |

- **Confirmed (Nemeth 25.9):** "A system of equations is a spatial arrangement". Each equation goes on its own line, with print's vertical alignment kept. Nemeth 25.10 adds the enlarged brace when print has one.
- **Confirmed (GTM 15.7):** each line starts with the enlarged brace, and print spacing is followed.
- **Confirmed (MathCAT#43):** this is the construct that prompted MathCAT's `⣍` row separator, because aligned equations run together as `53.1x` without one.
- **Inference:** same single-line choice as `matrix` and `piecewise`. Alignment, which we don't model, is lost on one line anyway.

## 4. How positions map to cells

All of this section is **inference**: neither code addresses editing or carets.

### 4.1 Each bead owns runs of cells

A translator can emit, for each bead, a sequence of runs. Each run is one of three kinds:

- **Own cells** of the bead: opening, separator and closing indicators, and the sign itself.
- **A slot's cells**, recursively.
- **Context cells:** cells the bead emits only because of what surrounds it.

Examples:

| Bead (Nemeth)        | Runs                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| `fraction`           | own `?` · slot numerator · own `/` · slot denominator · own `#` (with `,` prefixes from depth) |
| `radical` with index | own `<` · slot index · own `>` · slot radicand · own `]` (with `.` prefixes from depth)        |
| `subsup`             | own `;`-path · slot sub · own `^`-path · slot sup · context: return-to-level indicator         |
| `sum`                | own `".,s%` · slot lower · own `<` · slot upper · own `]`                                      |
| `char` `=`           | context: space · own `.k` · context: space                                                     |
| `char` digit         | context: `#` if at the start or after a space · own digit                                      |

### 4.2 Positions to cells

- A position is a gap in one strand.
- The gap before a bead maps to that bead's first cell, including any context cells in front of it. For `#5`, the caret before the 5 sits before the `#`.
- The gap after the last bead of a slot maps to the cell right after that slot's run. That cell is the next own cell of the parent: `/` for the end of a numerator, `#` for the end of a denominator, `]` for the end of a radicand.
- So the caret sits _on_ the indicator that follows, which is how a text caret before a character looks on a display.
- An empty slot shows a placeholder cell (2.5). The slot's single position maps to the placeholder's cell.

### 4.3 Cells with no bead counterpart

These cells need an explicit owner so that routing can map them back to a position.

- **Nemeth numeric indicator `#`**, UEB numeric indicator `#` and UEB `;` before a–j: owned by the following char. Routing to them gives the position before that char.
- **Spaces around Nemeth comparison signs**, and the space after a function name: owned by the comparison char. Route to the position before or after it.
- **Nemeth baseline or level restatement after a script** (`"`, or `^` inside a superscript): the `subsup`'s trailing context cell. It sits between the end of the script's last slot and the next bead. Routing there gives the position after the `subsup`.
  - These cells appear and disappear as the user types. For example, `x^2` followed by `+` gains a `"`, but followed by ` .k` it does not. Cells after the caret therefore shift as the user types, and the map must be rebuilt after each edit, which a translator run on every edit does anyway.
- **UEB grouping indicators `<` `>`** around a multi-item script, radical index or limit: own cells of the `subsup`, `radical` or `sum` bead. They come and go as the slot passes between one item and several, so a slot's first and last positions sit just inside them.
- **Nemeth complexity and order prefixes** (`,` on fraction indicators, `.` on radicals): part of the indicator cell run. They change when an inner fraction or radical is added or removed. Routing to any cell of a multi-cell indicator gives the same position as routing to its last cell.
- **The Nemeth modified-expression multipurpose indicator `"` and terminator `]`**: own cells of `sum`, `limit` and `integral`.
- **Grid separators** (`⣍` or the row brackets, entry spaces): own cells of `matrix`, `piecewise` and `system`. An entry space maps to the end of the entry before it. A row separator maps to the end of the row's last entry.

### 4.4 Consequences for #78

- **Inference:** one position can sit before several cells (`#` and a digit, `,?`). A routing key on any of them should land on the same position. The reverse map should pick the first cell, so the display cursor appears where the next thing begins.
- **Inference:** because context cells change as the user types, a simple "the caret moved one cell" check does not tell us what changed. Announcements must come from the model, not from comparing braille strings.
- **Inference:** a selection maps to the run of cells from the anchor's cell to the head's cell. A strand range that covers whole beads covers their context cells too.

## 5. What each code handles poorly

- **Nemeth:**
  - The level system is long-range state: one `"` or a space changes the meaning of everything after it, so one edit can change cells far from the caret. (Confirmed rules 14.8, inference about editing.)
  - Nested scripts need long indicators (`^;^`).
  - Words inside math need switch indicators (`,'if`).
  - Function names need recognition for spacing.
  - Matrices and systems are spatial only. The only single-line convention found uses an 8-dot cell.
- **UEB:**
  - Grade 1 indicator placement is intricate (GTM 1.7, revised 2025) unless the whole field is one grade 1 passage.
  - Scripts need grouping indicators for anything beyond one item, so x^(n+1) is longer than in Nemeth.
  - The dot-5 prefixes on operators make expressions longer.
  - Grids are spatial only. No single-line convention exists beyond MathCAT's row brackets.
- **Both:**
  - Neither marks the end of a summand, integrand or limit's operand, but neither does print.
  - Neither has an "empty slot" symbol for editing; Nemeth's omission symbol and UEB's omission forms come closest.
  - Neither has any notion of a caret.

## 6. Open questions for #78 (settled in ADR 0007)

1. **Which single-line grid convention**: MathCAT's Nemeth `⣍` (8-dot only), row-wrapped enlarged brackets (works in 6 dots, both codes), or something else. **Provisional**, test with braille readers.
2. **Integral limits**: scripts form (GTM's advice, Abraham, most common) or modified form (strictly matches our drawing). **Provisional.**
3. **UEB grade 1 strategy**: whole field as a grade 1 passage (implied or with `;;;`), or per-symbol indicators.
4. **Empty-slot placeholder**: Nemeth `=` (⠿) and UEB `$#d:` (⠫⠼⠙⠱), or something else.
5. **Function-name recognition**: share the "known names" heuristic planned for speech, so that Nemeth spacing and the numeric-subscript shortcut work for `sin`, `log` and friends.
6. **Mixed numbers**: whether a digit run directly before a digits-only fraction is a mixed number (both codes have special forms) or a product.
