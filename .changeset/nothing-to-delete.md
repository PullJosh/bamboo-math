---
"@bamboo-math/input": patch
---

In a key handler or `act`, `tx.delete()` with nothing selected, and `tx.insert([])` with nothing to replace, now do nothing. Before, they added an undo step, sent an `input` event and cleared what could be redone.
