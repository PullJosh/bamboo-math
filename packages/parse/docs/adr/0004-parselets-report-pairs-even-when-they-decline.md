# Parselets report pairs, even when they decline

- **Status:** Accepted
- **Date:** 2026-12-22

An input shows which brackets go together: it stretches a pair to what's between them, colors pairs by depth and marks the partner of the bracket at the caret. Each of these worked that out from the parsed nodes, with its own list of bracket characters. So brackets from someone else's parselet were left out, and so was every pair around something unfinished: in `(1/▢)`, with its denominator still empty, the bracket parselet declines, and its brackets shrank while the user typed.

So a parselet can report a **pair**, two items that go together, with `reader.givePair(open, close)`, and a parse returns every pair beside its result, issues and fragments.

- **Pairs outlive a decline**, unlike the ranges a parselet gives (ADR 0003). A pair says how the source is written, not what it means, so `(1+)` has one though it means nothing yet, and so does `(½]`, which never will.
- **No parselet sees pairs.** They're for whoever called `parse`, so ADR 0002 still holds: nothing passes between parselets but results, and scopes going down.
- **What parsed wins.** Several parselets can try the same items, so a pair is dropped if it shares an item with one already kept, or crosses it, and the pairs of what parsed are kept first.
- **`reader.skipTo(test)` finds the partner** when what's between doesn't parse. It moves over the source by running the same parselets and passes over the pairs they report, so the core has no list of brackets and one parselet needn't know of another's. Its results and issues are thrown away. A parse tries each place at most once in all its searches, and never one it has already read, so deep nesting stays fast.
- **Sources no parselet read are searched too**, when the source doesn't parse and the caller says what's nested in an item (`nestedIn`), so brackets in a bead the grammar doesn't know still pair.

## Considered options

- **Matching brackets in the input, from a list of characters**: rejected because it's a second copy of the grammar. `|a|b|c|` needs the parselets to pair, and a list leaves out brackets from outside.
- **Error nodes holding the brackets**: rejected for ADR 0001's reasons.
- **Guessing from the characters between**, without running parselets: rejected for the reason ADR 0002 gives against scanning for a bar.

## Consequences

- A source that parses costs what it did. One that doesn't takes somewhat longer, by about two fifths over random strands.
- The issues, fragments and source map are what they were without pairs.
- A bar after something that doesn't parse could open or close. The bar parselet closes it unless that leaves the bars after it unpaired.
