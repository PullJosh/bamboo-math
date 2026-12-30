# @bamboo-math/parse

## 0.2.0

### Minor Changes

- 64ca0ea: Parses say which brackets go together, in `pairs`, even around something that doesn't parse, as in `(1+)`. Make your own brackets with strands' new `definePairParselet`, such as `⌊x⌋`, and inputs grow them and match them at the caret like the built-in ones. For anything more unusual, a parselet can call the reader's new `givePair` and `skipTo`. The `bracketDepth` and `caretMatches` plugins use the pairs too, so brackets around unfinished math are marked, and `bracketDepth` now counts those of `|x|`, `sin(x)` and `[0,1)`.

## 0.1.0

### Minor Changes

- First release, for testing. Expect breaking changes in every release.
