# Context Map

## Contexts

- [Input](./packages/input/CONTEXT.md): customizable math inputs for the browser
- [Strands](./packages/strands/CONTEXT.md): an input's contents as plain data, and the parselets that turn beads into structs
- [Parse](./packages/parse/CONTEXT.md): the parser core and parselet kinds, shared by beads → structs and text → beads parsing
- [Parse LaTeX](./packages/parse-latex/CONTEXT.md): `parseLatex`, which reads LaTeX math into beads
- [Parse Plain Text](./packages/parse-plain-text/CONTEXT.md): `parsePlainText`, which reads math written as plain text into beads
- [Structs](./packages/structs/CONTEXT.md): shared data types for math expressions, relations, sets, and objects
- [Compute](./packages/compute/CONTEXT.md): functions that manipulate structs: simplifying, expanding, factoring, solving and evaluating
- [Graph](./packages/graph/CONTEXT.md): what a row of math draws on a graph, and finished images of graphs with alt text
