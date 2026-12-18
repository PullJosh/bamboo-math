# Structs

:::tip
Check the [examples page](/reference/structs/examples) for specific examples of how structs are used to represent each math concept.
:::

A "struct" is an object that represents some mathematical meaning. Here are some examples of math and the corresponding structs helper code:

| Math                                              | Structs Code                                                         |
| ------------------------------------------------- | -------------------------------------------------------------------- |
| $42$                                              | `integer(42)`                                                        |
| $x+y$                                             | `add("x", "y")`                                                      |
| $\pi$                                             | `constants.pi`                                                       |
| $3x^2-2x+5$                                       | `add(multiply(3, power("x", 2)), negate(multiply(2, "x")), 5)`       |
| $2x=6$                                            | `eq(multiply.implicit(2, "x"), 6)`                                   |
| $1<x\leq 3$                                       | `chain(1, "lt", "x", "le", 3)`                                       |
| $\begin{cases}x + y = 10 \\ x - y = 2\end{cases}$ | `system(eq(add("x", "y"), 10), eq(subtract("x", "y"), 2))`           |
| $\left\{ 2k \vert k \in \mathbb{Z} \right\}$      | `setBuilder(multiply.implicit(2, "k"), [["k", constants.integers]])` |
| $\sin (x)$                                        | `call(constants.sin, "x")`                                           |
| $\lim_{x \rightarrow 0^+} \ln x$                  | `limit(call.bare(constants.ln, "x"), "x", 0, "right")`               |
| $\int_1^\infty \frac{1}{x^2} dx$                  | `integral(divide(1, power("x", 2)), "x", 1, constants.infinity)`     |

The helper functions shown above return plain javascript objects representing the math.

## `structs` is comprehensive

The structs package is designed to include everything you need to represent any K-12 math expression, equation, or concept.

Structs are used to represent complete, correct math. To represent in-progress typing, use [strands](strands.mdx) instead.

## Structs are ready for computation

Alongside the `structs` package, we have a [compute](../computation/compute.md) package that can manipulate structs. It performs Computer Algebra System (CAS) operations like evaluating, simplifying, solving, and much more.

Additionally, since all structs are just plain javascript objects, you can write your own code to manipulate them in any way you wish.
