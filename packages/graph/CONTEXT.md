# Graph

What a row of math draws on a graph, and finished images of graphs with alt text. The sampling is compute's; this package decides what to sample, and draws it. It has no DOM, so images can be made on a server, and it doesn't draw interactive graphs: the graphing calculator does that itself, from what rows mean.

## Language

**Row**:
One line of a graph's list: an equation, an inequality, a function, points, or a definition other rows use. Rows are read together, so one can define what another uses.
_Avoid_: Expression (compute's word for something with a value), entry, line

**Meaning**:
What a row draws in a number of dimensions: curves, a region, points, a surface, a solid or a set on the number line, or a message saying why there's nothing.
_Avoid_: Interpretation, result

**Image**:
A finished picture of a graph, as an SVG, with its alt text and what couldn't be drawn. It's made once, and doesn't change.
_Avoid_: Figure, export, render

**Window**:
The part of the plane, or of the number line, an image shows. Curves stop exactly at its edges.
_Avoid_: Viewport, view (the graphing calculator's, which moves)

**Step**:
The space between grid lines. One written as a fraction or with π has its numbers written so too.
_Avoid_: Scale, interval

**Alt text**:
What someone can read from the image, in words. It leaves the equation out unless asked, since a test may ask for it, and says “about” for what can only be read roughly.
_Avoid_: Description, caption

**Problem**:
Why a row, or part of one, isn't in an image. The rest is drawn, so whoever uses an image nobody looks at first must check there are none.
_Avoid_: Error (options that make no sense throw one), warning
