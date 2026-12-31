# Context Map

## Contexts

- [Input](./packages/input/CONTEXT.md): customizable math inputs for the browser
- [Context Menu](./packages/context-menu/CONTEXT.md): `contextMenu`, a plugin that gives an input an accessible right-click menu
- [Strands](./packages/strands/CONTEXT.md): an input's contents as plain data, and the parselets that turn beads into structs
- [Parse](./packages/parse/CONTEXT.md): the parser core and parselet kinds, shared by beads → structs and text → beads parsing
- [LaTeX](./packages/latex/CONTEXT.md): `latex`, a flat format that reads LaTeX math into beads and writes beads as LaTeX
- [Plain Text](./packages/plain-text/CONTEXT.md): `plainText`, the format that reads and writes math as plain text, such as `(x+1)/2`
- [Braille](./packages/braille/CONTEXT.md): `nemeth` and `ueb`, the formats that read and write math in Nemeth braille, such as `⠹⠂⠌⠆⠼`, and in Unified English Braille, such as `⠼⠁⠌⠃`
- [Structs](./packages/structs/CONTEXT.md): shared data types for math expressions, relations, sets, and objects
- [Compute](./packages/compute/CONTEXT.md): functions that manipulate structs: simplifying, expanding, factoring, solving and evaluating
- [Graph](./packages/graph/CONTEXT.md): what a row of math draws on a graph, and finished images of graphs with alt text
