# Context Map

## Contexts

- [Input](./packages/input/CONTEXT.md): customizable math inputs for the browser
- [Beads](./packages/beads/CONTEXT.md): an input's contents as plain data, and the parselets that turn beads into structs (planned: still inside `input`)
- [Parse](./packages/parse/CONTEXT.md): the parser core and parselet kinds, shared by beads → structs and text → beads parsing (planned: not built yet)
- [Structs](./packages/structs/CONTEXT.md): shared data types for math expressions, relations, sets, and objects
- [Compute](./packages/compute/CONTEXT.md): functions that manipulate structs, each returning a trace of its steps
