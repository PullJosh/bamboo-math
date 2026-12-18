# Representations Overview

There are many ways to represent math. math-libraries provides **two core representations**, plus some import/export options like [plain text](/representations/plain-text) and [LaTeX](/representations/latex).

## Two core representations

### Strands

[Strands](/representations/strands) are used to represent math while it is being typed into an input. Strands are mostly a flat list of characters (which we call "beads"). The user can place a cursor between any two beads, and can insert/delete beads by typing.

Strands are different from plain text strings because beads in the strand can contain sub-strands, such as a fraction bead containing a numerator and denominator.

### Structs

[Structs](/representations/structs) are used to represent mathematical meaning. They are plain objects designed to be easy to manipulate mathematically. For example, they can be used to evaluate, simplify, solve, differentiate, and much more. Structs are nested according to the mathematical meaning of the expression. For example, $1 + 2 \cdot 3$ is represented as `add(1, multiply(2, 3))`.

## Working with the representations

math-libraries has first-class support for working with representations in the following ways.

### Parsing

User input is parsed into its mathematical meaning. The most common type of parsing is to convert **strands → structs**. You can also parse **LaTeX → strands**. (This can be chained with the first type of parsing to convert **LaTeX → structs**.)

All parsing is built on a common foundation. That common parser makes a few things easy...

- **Grammar:** You can add your own math notation by defining or extending a "grammar" that describes how different pieces of notation are parsed (and the reverse, how parsed content is written back out as notation).
- **Mapping:** The parser tells you which parts of the input and output correspond. This makes it easy to highlight relevant information or errors in the input and output.
- **Context:** You can provide contextual information to the parser to influence how it reads the input. For example, you can provide a list of function names that are valid in the current context, and the parser will treat those names as functions instead of variables.
- **Graceful errors:** The parser handles errors gracefully. When the input does not parse, the parser gives a partial result with pieces that are correct and specific information about what went wrong. This makes it easy to provide helpful feedback to the user.

### Computation

math-libraries provides a `compute` package with tons of helper functions for working with structs. You can evaluate, simplify, solve, differentiate, integrate, factor, and much more. These computer algebra system (CAS) features are plain functions, so you can also write your own functions to create custom algorithms.

### Writing

This is the reverse of parsing. Structs can be written out as strands, which converts their mathematical meaning into how they would be typed. Strands can then be written out as plain text or LaTeX.
