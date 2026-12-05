# TeX Gyre Pagella Math

The math font behind `@math-libraries/input/fonts/tex-gyre-pagella.css`, shipped as its authors publish it (see `packages/input/docs/adding-a-font.md`).

- **Source:** GUST e-foundry, https://www.gust.org.pl/projects/e-foundry/tg-math, the archive `texgyrepagella-math-1632.zip`, its latest release. The files are the archive's own: `opentype/texgyrepagella-math.otf`, and `doc/GUST-FONT-LICENSE.txt`, `doc/MANIFEST-TeX-Gyre-Pagella-Math.txt`, `doc/README-TeX-Gyre-Pagella-Math.txt` and `doc/INSTALL.txt`. The font is also on CTAN, in https://ctan.org/pkg/tex-gyre-math.
- **Version:** `Version 1.632`, as the OTF's `name` table gives it.
- **Files**, byte for byte as published (SHA-256):
  - `texgyrepagella-math.otf`, which the stylesheet loads and the generator reads: `1f9e010f60e947d0e925910009b2ea85ad54edc7cefb106f8cdefb9ffd1d5f2f`. The release has no WOFF2, so the stylesheet loads the OTF.
  - `GUST-FONT-LICENSE.txt`, the release's licence: `2bd69affc3da00715116f713f57eab9707e96daf3562ad0215987b15b9c16f73`.
  - `MANIFEST-TeX-Gyre-Pagella-Math.txt`, the release's manifest: `9eff8878dc44fe1333507e41d7005ec9c5522a811d4e3daeae9efd88c7730247`.
  - `README-TeX-Gyre-Pagella-Math.txt`: `71a3780122b5bf21af2c7186d93312a7be25aa5b1bb0c8853fa5ef287c1d5de8`.
  - `INSTALL.txt`: `70db56c19c5f364a6c868b334a6a9c4eefe6c0c5ec26a0c543cb5d0320c74ccf`.
  - `lppl-1-3c.txt`, the LaTeX Project Public License 1.3c that the GUST Font License is an instance of, from https://www.latex-project.org/lppl/lppl-1-3c.txt: `c1ae6e179a6d28bbd5c483fbacc744acc75e922d598281dc3390aab26126e163`.
- **Licence:** the GUST Font License, in `GUST-FONT-LICENSE.txt`: the LaTeX Project Public License 1.3c or later (`LPPL-1.3c`, in `lppl-1-3c.txt`), with a request, not a legal requirement, that derived works rename the fonts and files its manifest lists.
- **Part of the work:** this folder holds part of the release, which the LPPL counts as a modified version of it (clause 2). The whole work, with its test documents, is the archive above. Its authors and maintainers, B. Jackowski, P. Strzelczyk and P. Pianowski, don't support this copy or the marks drawn from it; report problems with them to this package.
- **Renamed:** nothing modified from the font (the marks in the stylesheet, the stylesheet's name, its classes) uses the font or file names `MANIFEST-TeX-Gyre-Pagella-Math.txt` asks derived works to change.
- **Trademark:** none.
- **Stylesheet:** `tex-gyre-pagella.css`, written by the generator from the OTF with `pnpm generate-fonts` in `packages/input`. Don't edit it by hand. It's a modified version of the font: its marks and big operators are drawn from the font's outlines, as its header says, and are licensed as the font is.
