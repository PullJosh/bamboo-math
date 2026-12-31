---
description: "Examples of making pictures of graphs with Bamboo: curves, inequalities and number lines, with alt text written for you."
---

# Graph examples

The graph package turns math such as `"y = x^2"` into a finished picture, with alt text that describes it for people who can't see it. These pages show the graphs you can make, with the code for each one.

The code is run whenever the docs are built, so the results are always what you'd get yourself.

## What to graph

`graphImage` makes a picture of a graph, as an SVG. You give it a list of rows, like the rows of a graphing calculator. Each row is an equation, an inequality, a function, some points, or a definition that other rows use.

A row is usually plain text, such as `"y = x^2"`. If your math is already a struct, the kind of object Bamboo uses to describe what math means, you can pass that instead.

### A curve

```ts run
graphImage({ rows: ["y = x^2 - 4x + 3"], x: [-3, 7], y: [-3, 7] });
```

`x` and `y` are the ends of each axis.

### A function

```ts run
graphImage({
  rows: ["f(x) = x^2", "y = f(x - 2) + 1"],
  x: [-5, 5],
  y: [-1, 9],
});
```

A row can use what another row defines, so the second row can use f.

### A value for a letter

```ts run
graphImage({ rows: ["a = 3", "y = a - x^2"], x: [-5, 5], y: [-5, 5] });
```

The row `a = 3` draws nothing itself. It says what a stands for, which the other row needs before it can be drawn.

### A hole

```ts run
graphImage({ rows: ["y = (x^2 - 1)/(x - 1)"], x: [-5, 5], y: [-5, 5] });
```

This looks like the line y = x + 1, but it has no value at x = 1. An open circle marks the gap.

### An asymptote

```ts run
graphImage({ rows: ["y = 1/(x - 1)"], x: [-5, 5], y: [-5, 5] });
```

The dashed line marks where the curve runs off to infinity.

### A piecewise function

```ts run
graphImage({
  rows: ["y = {(x^2, if x < 1),(3 - x, otherwise):}"],
  x: [-5, 5],
  y: [-5, 5],
});
```

Where the graph jumps, the closed dot is on the end that's part of the function, and the open circle is on the end that isn't.

### An equation that isn't a function

```ts run
graphImage({ rows: ["x^2 + y^2 = 9"], x: [-5, 5], y: [-5, 5] });
```

The equation doesn't need to start with “y =”.

### An equation that can't be solved for y

```ts run
graphImage({ rows: ["x^3 + y^3 = 3xy"], x: [-3, 3], y: [-3, 3] });
```

The curve goes through every point where the two sides of the equation are equal, so nothing has to be solved.

### A system of inequalities

```ts run
graphImage({ rows: ["y <= x + 2", "y > x^2 - 2"], x: [-5, 5], y: [-5, 5] });
```

Each row's region is shaded. A solid edge is part of the region, and a dashed edge isn't.

### Points

```ts run
graphImage({ rows: ["(-3, 1), (1, 2), (3, 4)"], x: [-5, 5], y: [-5, 5] });
```

A row can list several points, separated by commas.

### A struct

```ts run
graphImage({ rows: [eq("y", power("x", 3))], x: [-5, 5], y: [-5, 5] });
```

This row is built in code with functions from the structs package, instead of being written as text.

## Axes

`graphImage` shows both axes from −10 to 10 unless you choose something else. You can set where each axis starts and ends, the space between its grid lines, and its name, or leave out the numbers and grid.

Positions and spacing can be numbers, or math written as text, such as `"pi/2"`.

### Without a window

```ts run
graphImage({ rows: ["y = x + 3"] });
```

### An axis in π

```ts run
graphImage({
  rows: ["y = 2sin(x)"],
  x: ["-2pi", "2pi"],
  y: [-3, 3],
  xStep: "pi/2",
});
```

The numbers along an axis are written in the same way as its spacing. Since `xStep` is π/2 here, they're written with π.

### Axes with other names

```ts run
graphImage({
  rows: ["y = 5x"],
  x: [0, 8],
  y: [0, 40],
  xStep: 1,
  yStep: 5,
  axisNames: ["t", "d"],
});
```

Only the labels change. You still write the math with x and y.

### A blank grid

```ts run
graphImage({ rows: [], x: [-5, 5], y: [-5, 5], numbers: false });
```

With no rows, you get an empty grid for students to draw on.

### No grid

```ts run
graphImage({ rows: ["y = 2^x"], x: [-5, 5], y: [-2, 8], grid: false });
```

## Color and labels

`graphImage` gives each row the next color in `graphColors`, a list of colors that comes with the package. You can choose your own colors instead, or turn color off for printing.

Without color, rows are told apart by names written beside them.

### Black and white

```ts run
graphImage({
  rows: ["f(x) = x^2/2", "y = x + 1"],
  x: [-5, 5],
  y: [-2, 8],
  color: false,
});
```

Use this for pages that will be printed or photocopied. A function is labeled with its own name, such as f, and other rows are labeled A, B, C and so on.

### Colors and labels of your own

```ts run
graphImage({
  rows: [
    { math: "y = x", color: "purple", label: "p" },
    { math: "y = -x", color: "#008080", label: "q" },
  ],
  x: [-5, 5],
  y: [-5, 5],
  labels: true,
});
```

To style a row, pass an object with its math in `math`. `color` is a name from `graphColors` or a hex code, and `labels: true` shows the labels even though the graph has color.

### The usual colors

```ts run
graphColors;
```

Rows take these in order, starting again from the first when they run out.

## Number lines

`graphImage` draws a number line instead of a plane when `dimension` is 1. It shows the values of x that make each row true, which suits inequalities such as −1 < x ≤ 3.

### An inequality

```ts run
graphImage({ rows: ["-1 < x <= 3"], dimension: 1, x: [-5, 5] });
```

A closed dot means that the end is included, and an open circle means that it isn't.

### An equation

```ts run
graphImage({ rows: ["x^2 = 4"], dimension: 1, x: [-5, 5] });
```

### One that can't be solved

```ts run
graphImage({ rows: ["sin(x) > 0", "cos(x) = x"], dimension: 1, x: [-7, 7] });
```

The first has endlessly many solutions, and the second can't be solved with algebra. The ones in view are found by searching along the line.

### Numbers in a list

```ts run
graphImage({ rows: ["1, 2, 5/2"], dimension: 1, x: [0, 4] });
```

### In fractions

```ts run
graphImage({ rows: ["x >= 3/4"], dimension: 1, x: [0, 2], xStep: "1/4" });
```

The numbers are written as fractions because `xStep` is one.

## Alt text

`graphImage` writes alt text for every picture it makes, in `alt`. It describes what someone looking at the graph would see, such as where a curve rises and where it crosses the axes. The same text is included in the SVG.

### Without the equation

```ts run
graphImage({ rows: ["y = 2x + 1"], x: [-5, 5], y: [-5, 5] }).alt;
```

The description leaves out the equation, since it could give away the answer to a question about the graph.

### With the equation

```ts run
graphImage({ rows: ["y = 2x + 1"], x: [-5, 5], y: [-5, 5], altEquations: true })
  .alt;
```

Set `altEquations` when it's fine for the reader to know the equation.

### Several rows

```ts run
graphImage({ rows: ["y = 3", "y = -1"], x: [-5, 5], y: [-5, 5] }).alt;
```

Each row is identified in the way it is in the picture: by its color, or by the label beside it.

### Alt text of your own

```ts run
graphImage({
  rows: ["y = 2x + 1"],
  x: [-5, 5],
  y: [-5, 5],
  alt: "The cost of a taxi ride, by its length.",
}).alt;
```

Your text replaces the description. Use this when you know what the graph is about and Bamboo doesn't.

## Problems

`graphImage` draws the rows it can, and lists the ones it couldn't in `problems`. Each problem has the number of its row, counting from 0, and a message to show to the person who wrote it.

### A name with no value

```ts run
graphImage({ rows: ["y = x", "y = b x"] }).problems;
```

The first row is still drawn. If nobody will look at the picture before it's used, check that `problems` is empty.

### Math in three dimensions

```ts run
graphImage({ rows: ["z = x + y"] }).problems;
```

A picture can show a plane or a number line, but not a graph in 3D.

### A window that ends before it starts

```ts run throws
graphImage({ rows: ["y = x"], x: [3, 1] });
```

Options that make no sense throw an error, since that's a mistake in your code and not in someone's math.

## What rows mean

These functions are for building your own graphing calculator, where you do the drawing. If you only need a picture, use `graphImage` instead.

`rowMeaning` looks at one row and says what to draw for it: a curve, a region, some points, or a message when there's nothing to draw. First, two steps prepare the rows:

1. Parse each row with `rowContext`, which says that f, g and h are functions.
2. Pass all of the parsed rows to `rowScope`, which collects what they define, such as `a = 2`. Then `rowMeaning` can use those definitions.

The last argument of `rowMeaning` is the number of dimensions your graph shows: 1, 2 or 3.

### A curve

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

const rows = ["a = 2", "y = a x^2"].map(read);
const { scope, repeated } = rowScope(rows.map((row) => row.result));
rowMeaning(rows[1], scope, repeated, 2);
```

`node` is the expression for y. To get points to draw, evaluate it with the scope and a value for x.

### A definition

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

const rows = ["a = 2", "y = a x^2"].map(read);
const { scope, repeated } = rowScope(rows.map((row) => row.result));
rowMeaning(rows[0], scope, repeated, 2);
```

There's nothing to draw. `slider` is the number a is set to, so that you can show a slider for changing it.

### A name with no value

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

rowMeaning(read("y = b x"), {}, new Set(), 2);
```

`message` says what's wrong, in words you can show beside the row. `missing` is the name that needs a value, so you can offer to add it.

### A surface

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

rowMeaning(read("z = x + y"), {}, new Set(), 3);
```

In three dimensions, this row is a surface. `node` is the expression for z.

### Three dimensions, where two are shown

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

rowMeaning(read("z = x + y"), {}, new Set(), 2);
```

The same row can't be drawn on a plane. `needs` is the number of dimensions it would take.

### What every row defines

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

rowScope(["a = 2", "y = a x", "a = 5"].map((text) => read(text).result));
```

Two rows define a. Other rows use the last value, 5, and `rowMeaning` gives both of the rows that define it a message saying so.
