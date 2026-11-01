# Screen reader features that wait for parsing

The first version of screen reader support reads straight from the beads: MathSpeak-style speech, plus run readers for numbers, negatives, mixed numbers and function names. The features below need to know what the math _means_, which the beads alone can't say. They wait for the parser that turns an input's contents into structs (see `docs/agents/math-packages.md`). That parser is different from a flat format's parser, which turns text into beads and never gives meaning.

Each feature below says what it does for the user, what v1 does instead, what it needs from the parser, and which v1 extension points it plugs into, so that adding it needs no redesign.

## What every feature needs from the parser

All of them need the same thing first: **parse results that point back into the beads**. For every node of the parsed math, the range of beads it came from (a strand path and a gap range, the same positions a selection uses), plus a way to go from a bead to the smallest node that covers it. Contents that don't parse still need a partial result: the parts that did parse, and where it failed.

ADR 0016 already says how parse results reach reading: as an optional field on a bead reader's context, the way syntax highlighting would get them. Bead readers and run readers that don't look at the field keep working unchanged. Nothing outside reading should need parse results to keep working; without a parser every feature here falls back to what v1 does.

## Natural speech (ClearSpeak or SimpleSpeak style)

**For the user:** math read the way a teacher says it: "x squared", "the square root of x", "the fraction with numerator x plus 1 and denominator 2", or "x over 2" when both parts are simple, "the integral from 0 to 1 of x d x", "the limit as x approaches 0 of …".

**v1 instead:** MathSpeak only, read from the beads, at three verbosities. There's no speech style choice (#77). Piecewise and system readings ("Case … if") already come from the beads.

**Needs from the parser:** which parts are simple (a single number or letter); the bases of powers; how far "of" reaches after a function, sum, integral or limit; which letter is the variable of integration, for "d x"; and products versus implied multiplication.

**Plugs into:**

- Bead readers' speech functions read the parse result from the context (ADR 0016), and a second set of bead readers is passed for the natural style, so a third-party bead type adds natural speech by shipping another bead reader.
- Speech style becomes a user preference with its own preference store, an author-set starting value and allowed values, like verbosity (ADR 0018). The help screen gets its `<select>` automatically (ADR 0022).
- Research to start from: ClearSpeak and SimpleSpeak forms for each built-in bead type in Research: MathSpeak rules for the built-in bead types (#68, findings on the `research/mathspeak-rules` branch). The ClearSpeak rules document itself couldn't be found then.

## Better MathSpeak where v1 guesses

**For the user:** fewer wrong words in the v1 speech style.

**v1 instead:**

- The negative run reader says "negative" after an operator, relation, open bracket or comma, or at a strand's start, and "minus" otherwise (#108).
- `|…|` and `{…}` are read as characters, not StartAbsoluteValue … EndAbsoluteValue or StartSet … EndSet, because pairing them needs parsing (#68).
- Function names match anywhere in a letter run, so "cost" reads "cosine t" (#108).
- MathSpeak's "Baseline" between a letter and a digit ("n Baseline 2") is left out (#108).
- The mixed-number run reader says "and" only before a fraction of 1–9 over 1–99, which can be read with ordinal words ("3 and five eighths"). The parser's mixed-number parselet takes any whole-number numerator over a natural-number denominator, so 3 followed by 12/25 means 3 12/25 but is read "3, 12 over 25".

**Needs from the parser:** unary versus binary minus, paired delimiters, which letter runs are function applications, whether a digit after a letter is a subscript-like index or a product, and which digits and fractions form mixed numbers.

**Plugs into:** run readers replace or refine the built-in ones and read the parse result from the same context field. Since chunks follow run readers (ADR 0017 amendment), a better run reader also changes what the chunk keys move over, with no change to the chunk keys.

## Moving by term

**For the user:** move the caret past one mathematical term or factor at a time ("2x", "(a + b)", "sin x"), hearing it read whole, and climb out to the enclosing expression and back.

**v1 instead:** the chunk keys, Ctrl/Option+Left/Right, move past one bead or one run that a run reader reads as one, and read it whole (ADR 0017 amendment). Plain arrows move by bead; Tab jumps to empty slots.

**Needs from the parser:** the term and factor tree with bead ranges, and the smallest node around the caret.

**Plugs into:**

- New built-in key handlers ("Move by term", "Select by term", and out/in to the enclosing expression), taking actions in a transaction (ADR 0019), with `help` names so the help screen lists them (ADR 0022). Keys are left for later; per Research: which keys reach the page while a screen reader is in typing mode (#69), avoid A, B, I, L, M, N, S and T with Alt/Option+Shift.
- An exported helper that finds the next term boundary, like the chunk boundary helper, so authors can build their own.
- Whether term keys replace the chunk keys or sit beside them is a decision for then, best made with user testing.

## Describe

**For the user:** a short summary instead of a full reading: "an equation; left side a fraction, right side a polynomial of degree 2", or "the sum of 3 terms".

**v1 instead:** the review commands read all, where am I, read slot and read selection, all MathSpeak from the beads (#76).

**Needs from the parser:** the kind of each node (equation, inequality, sum, product, fraction, polynomial and its degree, function application) and how many children it has.

**Plugs into:** one more review command: a built-in key handler that changes nothing and makes an announcement (#76, ADR 0019), with a `help` name (ADR 0022). Alt/Option+Shift+D is free under the rules above. The description words would live in a describer passed beside the bead readers, replaceable like them.

## Validity feedback

**For the user:** hearing that the math is incomplete or malformed, and where: "unmatched open parenthesis", "operator with nothing after it", "empty denominator". Said on demand, and perhaps as a short cue when the input loses focus.

**v1 instead:** nothing beyond what the beads show: an empty slot is "blank" when read or crossed.

**Needs from the parser:** errors with bead ranges, from the partial parse result.

**Plugs into:**

- A review command that reads the errors (as Describe above), and an option to append them to the focus-out reading.
- The input's announcer, for authors who want to announce errors themselves (ADR 0021).
- Whether the input sets `aria-invalid` is for then. Answer checking (`packages/check`) is a different thing: it judges whether an answer is right, not whether it parses.

## Copying as speech or MathML

**For the user:** copy the math as words, to paste into a message or document that a screen reader reads, or as MathML, to paste into tools that read math.

**v1 instead:** copy and paste carry only the input's own clipboard formats. This write-up doesn't decide whether v1 also copies MathSpeak text or presentation MathML, which need no parsing. ADR 0016 notes that copying as speech would use the same reading functions.

**Needs from the parser:** natural-speech copy needs what natural speech needs, and content MathML needs the structs themselves.

**Plugs into:** the copy key handlers put content on the clipboard inside a transaction, only in real clipboard events (ADR 0019), so more formats are more MIME types in the same place. Content MathML comes from the structs, so it belongs with the structs packages, not with reading.

## Not here

- **Braille, output and input**: moved to the separate flat formats effort (Decide: how braille display users read and move through the input, #78). It needs flat-format parsing (text into beads), not this parser.
- **Speech in other languages, sound cues, graph sonification**: out of scope for reasons other than parsing (map: Wayfinder: screen reader support for the input, #64).
