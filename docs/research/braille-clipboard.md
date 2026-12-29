# Research: what copying braille math should put on the clipboard

For input ADR 0043. Researched 2026-12-29. **Confirmed** means read in the cited source; **Inference** is our reasoning.

## Answer in brief

There is no agreed standard. A braille mode should copy Unicode braille, as its field shows, and offer Braille ASCII as a separate command.

## Findings

- **Plain text fields (Inference):** a text field copies the characters it holds. Desmos's braille field holds Braille ASCII (`braille-output.md`), so its copying `x"6#a` for x+1 in UEB (seen by the owner) is probably the browser's ordinary copy, not a choice about the clipboard.
- **BANA, 2025 (Confirmed):** screen readers must keep a "no translation" option that passes ASCII or Unicode characters straight to the display. It should never be required or the default for print content. No preference between the two is given, and copying isn't mentioned. ([guidance](https://brailleauthority.org/sites/default/files/2025-02/The%20No%20translation%20Option%20in%20Screen%20Readers%20For%20Posting.pdf))
- **BANA, 2020 (Confirmed):** embossers and refreshable displays take braille ASCII as input, and translation software reads and writes it. Software for displays should stop using it as the default for edit fields when a UEB table is in use, but keep it as an option. ([position statement](https://brailleauthority.org/cbc/positionpaper/Position%20Paper%20on%20CBC%20and%20Braille%20ASCII%20Approved%20May%202020%20File%20for%20Posting%209-22-20.pdf))
- **JAWS Braille Math Editor (Confirmed secondhand):** copies MathML by default, or LaTeX or Braille ASCII. From the 2021 release notes quoted on the [BlindMath list](https://nfbnet.org/pipermail/blindmath_nfbnet.org/2021-May/009838.html); Freedom Scientific's page refused the request.
- **johnmcm.com's converter (Confirmed):** its main button copies Unicode braille, for documents and email. A second copies Braille ASCII, for embossers, notetakers and braille software. It has no ASCII form for a Nemeth matrix, because the row mark uses dots 7 and 8. ([page](https://johnmcm.com/math-to-braille))
- **Desmos on paste (Confirmed, `braille-typing.md`):** its field accepts six-dot Unicode braille as well as ASCII, so math copied from our input as Unicode should paste there.

## Why Unicode by default (Inference)

- It's what the field holds, so copying needs no special case.
- It always looks like braille. `x"6#a` in an email looks like broken math.
- ASCII is still needed for braille software and embossers, and only the user knows where the text is going, so it's a command and not an input author's option.
- ADR 0007 keeps grids to six dots, so they have a Braille ASCII form too.

## Not checked

What Word, JAWS or NVDA put on the clipboard for braille math, and how well Duxbury or BrailleBlaster take pasted Unicode braille.
