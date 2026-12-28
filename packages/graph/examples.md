---
description: Examples of what the graph package says about graphs.
---

# Graph examples

What an image of a graph says, and what couldn't be drawn. Every block of code is run when the docs are built, so the results are exactly what the package returns.

## Alt text

`graphImage` describes each image it makes in words, as someone looking at it would read it.

### A curve

```ts run
graphImage({ rows: ["y = x^2 - 4x + 3"], x: [-3, 7], y: [-3, 7] }).alt;
```

It leaves the equation out, which could give away the answer to a question about the graph.

### With its equation

```ts run
graphImage({ rows: ["y = 2x + 1"], x: [-5, 5], y: [-5, 5], altEquations: true })
  .alt;
```

### A region

```ts run
graphImage({ rows: ["x^2 + y^2 < 9"], x: [-5, 5], y: [-5, 5] }).alt;
```

### Several rows

```ts run
graphImage({ rows: ["y = 3", "y = -1"], x: [-5, 5], y: [-5, 5] }).alt;
```

Rows are told apart as they are in the image: by color, or by the names beside them in one without color.

### An axis in π

```ts run
graphImage({
  rows: ["y = sin(x)"],
  x: ["-pi", "pi"],
  y: [-2, 2],
  xStep: "pi/2",
}).alt;
```

### A number line

```ts run
graphImage({ rows: ["-1 < x <= 3"], dimension: 1, x: [-5, 5] }).alt;
```

## Problems

`graphImage` draws what it can, and says what it couldn't.

### A name with no value

```ts run
graphImage({ rows: ["y = x", "y = b x"] }).problems;
```

### A window that ends before it starts

```ts run throws
graphImage({ rows: ["y = x"], x: [3, 1] });
```
