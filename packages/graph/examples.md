---
description: Graphs drawn by the graph package, with the code that draws them.
---

# Graph examples

Images of graphs, each with the alt text it comes with, and what the package says about the math in them. Every block of code is run when the docs are built, so the results are exactly what the package returns.

## What to graph

`graphImage` draws rows of math, written as plain text or built as structs.

### A curve

```ts run
graphImage({ rows: ["y = x^2 - 4x + 3"], x: [-3, 7], y: [-3, 7] });
```

### A function

```ts run
graphImage({
  rows: ["f(x) = x^2", "y = f(x - 2) + 1"],
  x: [-5, 5],
  y: [-1, 9],
});
```

Rows are read together, so one can use what another defines.

### A value for a letter

```ts run
graphImage({ rows: ["a = 3", "y = a - x^2"], x: [-5, 5], y: [-5, 5] });
```

A row that only defines something draws nothing, but `y = a - x^2` couldn't be drawn without it.

### A hole

```ts run
graphImage({ rows: ["y = (x^2 - 1)/(x - 1)"], x: [-5, 5], y: [-5, 5] });
```

### An asymptote

```ts run
graphImage({ rows: ["y = 1/(x - 1)"], x: [-5, 5], y: [-5, 5] });
```

### A piecewise function

```ts run
graphImage({
  rows: ["y = {(x^2, if x < 1),(3 - x, otherwise):}"],
  x: [-5, 5],
  y: [-5, 5],
});
```

A jump has a closed dot on the end that's part of the function and an open circle on the end that isn't.

### An equation that isn't a function

```ts run
graphImage({ rows: ["x^2 + y^2 = 9"], x: [-5, 5], y: [-5, 5] });
```

### An equation that can't be solved for y

```ts run
graphImage({ rows: ["x^3 + y^3 = 3xy"], x: [-3, 3], y: [-3, 3] });
```

It's drawn where its two sides are equal, without solving it.

### A system of inequalities

```ts run
graphImage({ rows: ["y <= x + 2", "y > x^2 - 2"], x: [-5, 5], y: [-5, 5] });
```

A boundary is solid where it's part of the region, and dashed where it isn't.

### Points

```ts run
graphImage({ rows: ["(-3, 1), (1, 2), (3, 4)"], x: [-5, 5], y: [-5, 5] });
```

### A struct

```ts run
graphImage({ rows: [eq("y", power("x", 3))], x: [-5, 5], y: [-5, 5] });
```

## Axes

`graphImage` shows from −10 to 10 along both axes unless it's told otherwise. The ends of an axis and its step can be numbers, or math written as text.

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

The numbers along an axis are written the way its step is.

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

The names are only labels. The math is still written in x and y.

### A blank grid

```ts run
graphImage({ rows: [], x: [-5, 5], y: [-5, 5], numbers: false });
```

Something for students to draw on.

### No grid

```ts run
graphImage({ rows: ["y = 2^x"], x: [-5, 5], y: [-2, 8], grid: false });
```

## Color and labels

`graphImage` gives rows the colors in `graphColors` in turn, and tells them apart by name where there's no color.

### Black and white

```ts run
graphImage({
  rows: ["f(x) = x^2/2", "y = x + 1"],
  x: [-5, 5],
  y: [-2, 8],
  color: false,
});
```

This is for printing and photocopying. A function has its own name, and other rows are A, B, C and so on.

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

### The usual colors

```ts run
graphColors;
```

## Number lines

`graphImage` draws a number line when `dimension` is 1, with the solutions of rows in x.

### An inequality

```ts run
graphImage({ rows: ["-1 < x <= 3"], dimension: 1, x: [-5, 5] });
```

### An equation

```ts run
graphImage({ rows: ["x^2 = 4"], dimension: 1, x: [-5, 5] });
```

### One that can't be solved

```ts run
graphImage({ rows: ["sin(x) > 0", "cos(x) = x"], dimension: 1, x: [-7, 7] });
```

### Numbers in a list

```ts run
graphImage({ rows: ["1, 2, 5/2"], dimension: 1, x: [0, 4] });
```

### In fractions

```ts run
graphImage({ rows: ["x >= 3/4"], dimension: 1, x: [0, 2], xStep: "1/4" });
```

## Alt text

`graphImage` describes each image it makes in words, as someone looking at it would read it.

### Without the equation

```ts run
graphImage({ rows: ["y = 2x + 1"], x: [-5, 5], y: [-5, 5] }).alt;
```

The equation is left out, since it could give away the answer to a question about the graph.

### With the equation

```ts run
graphImage({ rows: ["y = 2x + 1"], x: [-5, 5], y: [-5, 5], altEquations: true })
  .alt;
```

### Several rows

```ts run
graphImage({ rows: ["y = 3", "y = -1"], x: [-5, 5], y: [-5, 5] }).alt;
```

Rows are told apart as they are in the image: by color, or by the names beside them in one without color.

### Alt text of your own

```ts run
graphImage({
  rows: ["y = 2x + 1"],
  x: [-5, 5],
  y: [-5, 5],
  alt: "The cost of a taxi ride, by its length.",
}).alt;
```

## Problems

`graphImage` draws what it can, and says what it couldn't.

### A name with no value

```ts run
graphImage({ rows: ["y = x", "y = b x"] }).problems;
```

The first row is still drawn. Check that `problems` is empty before using an image nobody will look at.

### Math in three dimensions

```ts run
graphImage({ rows: ["z = x + y"] }).problems;
```

### A window that ends before it starts

```ts run throws
graphImage({ rows: ["y = x"], x: [3, 1] });
```

Options that make no sense throw, unlike math that can't be graphed.

## What rows mean

`rowMeaning` says what a row draws, for an app that draws graphs itself, as a graphing calculator does. It needs what all of the rows define, from `rowScope`, and rows that were read with `rowContext`.

### A curve

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

const rows = ["a = 2", "y = a x^2"].map(read);
const { scope, repeated } = rowScope(rows.map((row) => row.result));
rowMeaning(rows[1], scope, repeated, 2);
```

`node` is y, to evaluate with the scope and a value for x.

### A definition

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

const rows = ["a = 2", "y = a x^2"].map(read);
const { scope, repeated } = rowScope(rows.map((row) => row.result));
rowMeaning(rows[0], scope, repeated, 2);
```

There's nothing to draw, but its number can have a slider.

### A name with no value

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

rowMeaning(read("y = b x"), {}, new Set(), 2);
```

### A surface

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

rowMeaning(read("z = x + y"), {}, new Set(), 3);
```

### Three dimensions, where two are shown

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

rowMeaning(read("z = x + y"), {}, new Set(), 2);
```

### What every row defines

```ts run
const { parselets } = resolveGrammar([defaultGrammar()]);
const read = (text: string) =>
  parseStructs(plainText().read(text).result ?? [], parselets, rowContext);

rowScope(["a = 2", "y = a x", "a = 5"].map((text) => read(text).result));
```

The name `a` is defined twice. Other rows use its last value, and the two that define it say it's defined more than once.
