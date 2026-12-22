---
"@bamboo-math/strands": patch
---

`serializePlainText` puts a space between operators that would read as one: a minus right after a plus is written `+ -`, since `+-` is how `±` is written.
