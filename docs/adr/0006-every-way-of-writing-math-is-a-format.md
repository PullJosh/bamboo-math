# Every way of writing math is a format, made of pieces that read and write

- **Status:** Accepted; `defineFormat`, LaTeX, plain text, the clipboard and the braille formats are built
- **Date:** 2026-12-29
- **Supersedes in part:** ADR 0003's bead serializers on bead types, and its fixed list of what a copy puts on the clipboard; its rules for how plain text and LaTeX are written, and pasting the lossless beads first, stand
- **Amended:** 2026-12-31, the braille formats share one package (see the amendment below)
- **Restores:** ADR 0001's "each of these packages will also write its own form back out"

Editing modes (input ADR 0043) need Nemeth and UEB as well as plain text and LaTeX, and input authors should be able to add others, such as Typst. ADR 0003 put `plainText` and `latex` serializers on every bead type. Carrying on that way would mean strands knowing the name of every format, and a third-party format being second-class. Reading was separate again, and closed: only `parse-latex`'s `symbols` option could change it.

So **plain text, LaTeX, Nemeth and UEB are all flat formats, built the same way, from pieces that both read and write**, as grammar pieces do for structs (ADR 0005). The names below are sketches.

```ts
// Shipped beside the overline bead
export const overlineLatex = defineLatexPiece("overline", () => ({
  parselets: [overlineParselet],
  writers: {
    overline: (_, write) => ["\\overline{", write("body"), "}"],
  },
}));

// A plugin brings its pieces for every format
const overlines = definePlugin("overlines", () => ({
  beads: [overline],
  formatPieces: [overlineLatex(), overlinePlainText(), overlineNemeth()],
}));
```

## Rules

- **A piece holds parselets and writers**, and writers are keyed by bead type name. A later piece wins, so replacing a built-in rule works like adding one.
- **Writers describe their own bead; the format joins.** Anything that depends on a bead's neighbors is the format's: plain text's parentheses, and Nemeth's return to the baseline (`x^2"+1`, but `x^2 .k #4`), numeric indicators and spaces around `=`. Each format has its own kind of written part, as plain text has text and whether it's closed, and its own way of joining them.
- **An input plugin can carry format pieces.** Each goes to the format it was made for, and is ignored if the input doesn't use that format. Code with no input passes pieces to the format itself.
- **Reading is strict or recovering.** Paste reads strictly, as before: text that doesn't read whole falls through to the next type. A text mode recovers: it keeps the structure around a problem, fills in missing closing braces, and puts only what it can't understand in an `unread` bead. Either way the issues are reported.
- **A bead with no writer is written as its contents**, with an issue naming the bead type and a console warning for the developer. Copying still works, and the lossless beads are on the clipboard too.
- **The clipboard is configured with formats, not modes**, by MIME type. The default is plain text as `text/plain` and LaTeX as `application/x-latex`. The lossless beads are always written and always read first. Paste reads with the same formats, pieces from plugins included.
- **Each format is one package that reads and writes**: `@bamboo-math/plain-text` (was `parse-plain-text`), `@bamboo-math/latex` (was `parse-latex`), and `@bamboo-math/braille` for both Nemeth and UEB (amended 2026-12-31; they had a package each). What they share, such as `defineFormat`, is in strands, which they already depend on.

## Considered options

- **A serializer per format on the bead type** (ADR 0003, extended): a bead arrives complete and a missing serializer is a type error. Rejected because strands would have to know every format, and reading would still be defined somewhere else. The type error mattered most when a missing serializer broke copying; now it only degrades it.
- **Keeping the two serializers and using pieces for the rest**: rejected as two mechanisms for one job.
- **A generic form for a bead with no writer**, its slots inside grouping indicators and called done (#78): rejected as a silent change of meaning. The contents are still what's written, but always with an issue.
- **Writers that look at their neighbors**: rejected because every author, third-party ones included, would have to get rules like Nemeth's baseline indicator right.

## Consequences

- A breaking release: `serialize` leaves `defineBeadType` and `defineBead`, `serializePlainText` and `serializeLatex` go, and two packages are renamed.
- A forgotten piece is a warning at run time, not a type error, so those warnings have to be loud and specific.
- A writer can only say what its format's written parts allow, so Nemeth's and UEB's need careful design.
- The cells themselves, such as how a grid fits on one line, are in ADR 0007.

## Amendment: the braille formats share one package (2026-12-31)

Nemeth and UEB began as `@bamboo-math/nemeth` and `@bamboo-math/ueb`, with a third package, `@bamboo-math/braille`, for what they share. All three are now `@bamboo-math/braille`. The formats themselves are still separate, each with its own pieces, in `src/nemeth` and `src/ueb`.

- **They're used together.** An input has both as editing modes by default. A plugin with a bead type of its own needs a piece for each, and `take` from the shared package, so it imported from all three.
- **The shared package had little use alone.** Most of it was there only because two packages needed it.
- **Separate packages gained little.** All the packages are released together at one version, and anyone who installs `input` gets both formats anyway.

The rule for other formats stands: one package each. It's worth sharing one only when formats have both code and users in common.
