---
description: "Examples of Bamboo doing algebra and calculus: simplifying, solving, factoring, differentiating, integrating, evaluating and graphing."
---

# Compute examples

The compute package works out math that's stored as structs, the objects Bamboo uses to describe what math means. These pages show what each function does, from simplifying a sum to preparing a graph.

Each example shows the math that goes in and what comes out, with the code and the JSON it returns. The code is run whenever the docs are built, so the results are always what you'd get yourself.

## Arithmetic

`simplifyArithmetic` works out the numbers in an expression and removes parts that do nothing, such as adding 0 or multiplying by 1. It doesn't do any algebra: to turn 3x + 2x into 5x, see [Combining like terms](/reference/compute/examples/combining-like-terms).

### Numbers and identities

```ts run
const input = add(multiply(2, 3), multiply("x", 1), 0, negate(negate("a")));
simplifyArithmetic(input);
```

### Inside an equation

```ts run
const input = eq(add("x", 0), subtract(5, rational(-2)));
simplifyArithmetic(input);
```

Every part of the math is simplified, so both sides of the equation are.

### Signs of terms

```ts run
const input = subtract(add("x", rational(-3)), negate("y"));
simplifyArithmetic(input);
```

Adding a negative number becomes subtraction, and subtracting a negative becomes addition.

### Keeps how numbers were written

```ts run
const input = multiply.dot(decimal("0.5"), 3, grouped(add("y", 1), "square"));
simplifyArithmetic(input);
```

The input has a decimal, so the product is a decimal too. The sum in square brackets has nothing to simplify, so it stays exactly as it was.

### Only inside at

```ts run
const input = eq(add("x", 0), add("y", 0));
simplifyArithmetic(input, { at: ["operands", 1] });
```

`at` limits the work to one part of the math. It's a path, the list of property names and indexes that leads there. This one leads to the equation's right side.

### Nothing to do

```ts run
const input = add(multiply.implicit(2, "x"), 1);
simplifyArithmetic(input);
```

When there's nothing to simplify, you get back the same object you passed in, so you can check with `===`.

## Combining like terms

`combineLikeTerms` adds up the terms that have the same variables and powers, so 3x + 2x becomes 5x. It also puts the terms in order, with the highest power first.

### Integer coefficients

```ts run
const input = add(multiply.implicit(3, "x"), 5, multiply.implicit(2, "x"));
combineLikeTerms(input);
```

### Several groups

```ts run
const input = add(
  5,
  "x",
  power("x", 2),
  multiply.implicit(2, "x"),
  multiply.implicit(3, power("x", 2)),
  1,
);
combineLikeTerms(input);
```

### Rational coefficients

```ts run
const input = add(
  multiply.implicit(fraction(1, 2), "x"),
  multiply.implicit(fraction(1, 3), "x"),
);
combineLikeTerms(input);
```

### Several variables

```ts run
const input = add(
  multiply.implicit("x", "y"),
  multiply.implicit(2, "y", "x"),
  "x",
);
combineLikeTerms(input);
```

xy and yx count as like terms, because the order of the variables doesn't matter.

### Opaque parts

```ts run
const input = add(
  multiply.implicit(3, call.bare(constants.sin, "x")),
  multiply.implicit(2, call.bare(constants.sin, "x")),
);
combineLikeTerms(input);
```

sin x can't be broken down any further, so it's treated as if it were a single variable, and 3 sin x and 2 sin x combine.

### Terms that cancel

```ts run
const input = subtract(
  add(multiply.implicit(3, "x"), 5),
  multiply.implicit(3, "x"),
);
combineLikeTerms(input);
```

Terms that add up to 0 are left out.

### Nothing to do

```ts run
const input = add("x", "y", 1);
combineLikeTerms(input);
```

No two terms are alike and they're already in order, so the sum comes back unchanged.

## Expanding

`expand` multiplies out brackets, so (x + 2)(x − 3) becomes x² − x − 6. It works on products and powers of sums, and then combines like terms. `factor` does the reverse.

### Product of binomials

```ts run
const input = multiply.implicit(
  grouped(add("x", 2)),
  grouped(subtract("x", 3)),
);
expand(input);
```

### Without combining

```ts run
const input = multiply.implicit(
  grouped(add("x", 2)),
  grouped(subtract("x", 3)),
);
expand(input, { combine: false });
```

With `combine: false`, you see every term from the multiplication, in the order they come up, before like terms are combined.

### Power of a sum

```ts run
const input = power(grouped(add("x", 1)), 3);
expand(input);
```

### Distributing a negative

```ts run
const input = subtract("x", grouped(add(multiply.implicit(2, "x"), 1)));
expand(input);
```

### Nested products

```ts run
const input = multiply.implicit(
  2,
  grouped(
    add("x", multiply.implicit(grouped(add("x", 1)), grouped(add("x", 2)))),
  ),
);
expand(input);
```

The product inside is expanded first, and then the one around it.

### Both sides of an equation

```ts run
const input = eq(
  multiply.implicit(grouped(add("x", 1)), grouped(add("x", 1))),
  multiply.implicit(2, grouped(add("x", 3))),
);
expand(input);
```

### One side, with at

```ts run
const input = eq(
  multiply.implicit(grouped(add("x", 1)), grouped(add("x", 1))),
  multiply.implicit(2, grouped(add("x", 3))),
);
expand(input, { at: ["operands", 1] });
```

`at` is a path to the part to expand. This one leads to the equation's right side, so the left side stays as it is.

## Collecting

`collect` groups terms by the powers of one variable, so ax + bx becomes (a + b)x. You choose the variable, and every other letter is treated as part of a coefficient.

### By x

```ts run
const input = add(
  multiply.implicit("a", "x"),
  multiply.implicit("b", "x"),
  "c",
);
collect(input, "x");
```

### Several powers

```ts run
const input = add(
  multiply.implicit("a", power("x", 2)),
  multiply.implicit("b", "x"),
  multiply.implicit("c", power("x", 2)),
  "d",
  multiply.implicit(2, "x"),
);
collect(input, "x");
```

### The variable matters

```ts run
const input = add(multiply.implicit("x", "y"), multiply.implicit(3, "y"));
collect(input, "y");
```

This collects the terms with y in them. Collecting by x would change nothing, since only one term has an x.

## Solving

`solveFor` rearranges an equation to get one variable on its own, as in y = 2 − 2x/3. It treats every other letter as a number.

It can solve an equation that's linear or quadratic in the variable. It can also solve one where the variable only appears once as a power, such as y³, or (y + 1)³.

The result has the solved equation in `solved`, and each solution separately, with no ±, in `solutions`. When the equation can't be solved, `problem` says why. For equations with endlessly many solutions, such as cos x = 0, use `solveSet` instead.

### Linear

```ts run
const input = eq(add(multiply.implicit(2, "x"), multiply.implicit(3, "y")), 6);
solveFor(input, "y").solved;
```

### A coefficient with another variable

```ts run
const input = eq(add(multiply.implicit("x", "y"), "y"), 1);
solveFor(input, "y").solved;
```

The two terms with y are combined into (x + 1)y, so the solution divides by x + 1.

### A square root

```ts run
const input = eq(add(power("x", 2), power("y", 2)), 16);
solveFor(input, "y").solved;
```

### Another root

```ts run
const input = eq(add(power("x", 3), power("y", 3)), 1);
solveFor(input, "y").solved;
```

Every number has exactly one real cube root, so there's no ± here.

### The quadratic formula

```ts run
const input = eq(add(power("y", 2), "y"), "x");
solveFor(input, "y").solved;
```

### Each value

```ts run
const input = eq(add(power("y", 2), multiply.implicit(3, "y"), 2), 0);
solveFor(input, "y").solutions;
```

`solutions` lists the solutions one by one, which is easier to use in code than an equation with ±.

### A problem

```ts run
const input = eq(add(power("y", 3), "y"), "x");
solveFor(input, "y").problem;
```

This has both y³ and y, which `solveFor` can't handle. It could solve the same equation for x, since x = y³ + y.

## Solution sets

`solveSet` finds every value of a variable that makes an equation true, and gives them as a set. That lets it solve equations with endlessly many solutions, such as cos x = 0.

What `solveFor` can solve becomes a list of values, such as {−2, 2}. The endless solutions of sin, cos and tan become a rule, such as “π/2 + kπ for every integer k”. When it can't solve the equation, `problem` says why.

`elementsBetween` lists the members of a set within a range, from lowest to highest, for example to mark them on a graph.

### A finite set

```ts run
const input = eq(power("x", 2), 4);
solveSet(input, "x").set;
```

These are the same two solutions that `solveFor` finds, given as a set.

### Endless solutions

```ts run
const input = eq(call(constants.cos, "x"), 0);
solveSet(input, "x").set;
```

The set is described by a rule, with k standing for any integer.

### Two families

```ts run
const input = eq(call(constants.sin, "x"), fraction(1, 2));
solveSet(input, "x").set;
```

There are two groups of solutions, each repeating every 2π, so the result is the union of two sets. arcsin ½ is left as it is, and isn't turned into π/6 yet.

### Inside a function

```ts run
const input = eq(call(constants.cos, multiply.implicit(2, "x")), 0);
solveSet(input, "x").set;
```

First cos is solved for what's inside it, 2x, and then `solveFor` solves that for x.

### A product equal to 0

```ts run
const input = eq(multiply.implicit("x", call(constants.sin, "x")), 0);
solveSet(input, "x").set;
```

A product is 0 when any of its factors is, so each factor is solved separately. In the same way, |u| = 0, √u = 0 and uⁿ = 0 are all solved as u = 0.

### A problem

```ts run
const input = eq(call(constants.sin, add(power("x", 3), "x")), 0);
solveSet(input, "x").problem;
```

sin is 0 when x³ + x = kπ, and `solveFor` can't solve that for x.

### Elements in a range

```ts run
const input = eq(call(constants.cos, "x"), 0);
const { set } = solveSet(input, "x");
elementsBetween(set, {}, -5, 5).map((e) => e.exact);
```

`exact` is each solution as a struct, with an integer put in for k. `at` has the same solution as an ordinary JavaScript number.

### Values from the scope

```ts run
const input = eq(call(constants.sin, subtract("x", "a")), 0);
const { set } = solveSet(input, "x");
elementsBetween(set, { a: 1 }, 0, 7).map((e) => e.at);
```

The second argument is a scope: an object with the value of each name the set depends on. Here a is 1.

### Can't be listed

```ts run
const input = eq(call(constants.sin, power("x", 2)), 0);
const { set } = solveSet(input, "x");
elementsBetween(set, {}, -4, 4);
```

The solutions, x = ±√(kπ), aren't evenly spaced, so there's no direct way to tell which values of k are in range. The result is `undefined`, as it is when the range has more than 4096 elements.

## Greatest common factor

`factor` starts by taking out everything that all the terms share, both numbers and variables. So 6x³ + 9x² becomes 3x²(2x + 3).

If the first term is negative, it takes out a negative factor. If there are fractions, it takes out a fraction, to leave whole numbers inside. Turn these off with the options `negativeGcf` and `rationalGcf`.

### Numeric and variable

```ts run
const input = add(
  multiply.implicit(6, power("x", 3)),
  multiply.implicit(9, power("x", 2)),
);
factor(input);
```

### Several variables

```ts run
const input = add(multiply.implicit(6, "x", "y"), multiply.implicit(9, "y"));
factor(input);
```

### Negative leading coefficient

```ts run
const input = add(
  negate(multiply.implicit(2, power("x", 2))),
  multiply.implicit(4, "x"),
);
factor(input);
```

Taking out −2x instead of 2x leaves a sum that starts with a positive term.

### Negative GCF turned off

```ts run
const input = add(
  negate(multiply.implicit(2, power("x", 2))),
  multiply.implicit(4, "x"),
);
factor(input, { negativeGcf: false });
```

### Rational coefficients

```ts run
const input = add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3));
factor(input);
```

Taking out 1/6 leaves only whole numbers inside. It's the greatest common factor of the numerators over the least common multiple of the denominators.

### Rational GCF turned off

```ts run
const input = add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3));
factor(input, { rationalGcf: false });
```

There's nothing else to take out, so the sum comes back unchanged.

## Squares

`factor` recognizes two patterns made from squares. A difference of squares, such as x² − 9, becomes (x − 3)(x + 3). A perfect square, such as x² + 6x + 9, becomes (x + 3)².

If an expression matches no pattern that `factor` knows, it comes back unchanged.

### Difference of squares

```ts run
const input = subtract(power("x", 2), 9);
factor(input);
```

### With a leading coefficient

```ts run
const input = subtract(multiply.implicit(4, power("x", 2)), 25);
factor(input);
```

### Two variables

```ts run
const input = subtract(power("x", 2), power("y", 2));
factor(input);
```

### Perfect square

```ts run
const input = add(power("x", 2), multiply.implicit(6, "x"), 9);
factor(input);
```

### Perfect square with a minus

```ts run
const input = add(
  subtract(
    multiply.implicit(4, power("x", 2)),
    multiply.implicit(12, "x", "y"),
  ),
  multiply.implicit(9, power("y", 2)),
);
factor(input);
```

### A sum of squares doesn't factor

```ts run
const input = add(power("x", 2), 9);
factor(input);
```

This doesn't factor using real numbers, so the same object comes back.

## Trinomials

`factor` factors expressions of the form ax² + bx + c, such as x² + 5x + 6, when the factors have whole-number coefficients. It looks for two numbers that multiply to ac and add to b, as you would by hand.

### x² + bx + c

```ts run
const input = add(power("x", 2), multiply.implicit(5, "x"), 6);
factor(input);
```

### Negative b and c

```ts run
const input = subtract(subtract(power("x", 2), "x"), 6);
factor(input);
```

### Two variables

```ts run
const input = add(
  power("x", 2),
  multiply.implicit(5, "x", "y"),
  multiply.implicit(6, power("y", 2)),
);
factor(input);
```

### A leading coefficient other than 1

```ts run
const input = add(
  subtract(multiply.implicit(2, power("x", 2)), multiply.implicit(7, "x")),
  3,
);
factor(input);
```

### Doesn't factor over the integers

```ts run
const input = add(power("x", 2), "x", 1);
factor(input);
```

No two whole numbers multiply to 1 and add to 1, so the expression comes back unchanged.

## Cubes and grouping

`factor` recognizes sums and differences of cubes, such as x³ − 8. It also factors expressions with four terms by grouping: it factors the first two terms and the last two separately, and then takes out what they share.

### Difference of cubes

```ts run
const input = subtract(power("x", 3), 8);
factor(input);
```

### Sum of cubes

```ts run
const input = add(multiply.implicit(8, power("x", 3)), power("y", 3));
factor(input);
```

### Grouping

```ts run
const input = add(
  power("x", 3),
  multiply.implicit(2, power("x", 2)),
  multiply.implicit(3, "x"),
  6,
);
factor(input);
```

The pairs are x²(x + 2) and 3(x + 2), which share x + 2.

### A grouping that fails

```ts run
const input = add(
  power("x", 3),
  multiply.implicit(2, power("x", 2)),
  multiply.implicit(3, "x"),
  5,
);
factor(input);
```

The two pairs have no factor in common here, so the expression comes back unchanged.

## Factoring completely

`factor` keeps going until nothing factors any further. It works in the order most textbooks teach: first it takes out the greatest common factor, then it tries special patterns and trinomials, and then grouping. It does this for every expression inside the math you give it, and again for each factor it finds.

### GCF, then a difference of squares

```ts run
const input = subtract(multiply.implicit(2, power("x", 2)), 18);
factor(input);
```

### GCF, then a trinomial

```ts run
const input = add(
  multiply.implicit(2, power("x", 2)),
  multiply.implicit(10, "x"),
  12,
);
factor(input);
```

### GCF, then a trinomial with a ≠ 1

```ts run
const input = add(
  subtract(
    multiply.implicit(4, power("x", 3)),
    multiply.implicit(14, power("x", 2)),
  ),
  multiply.implicit(6, "x"),
);
factor(input);
```

### Grouping, then a difference of squares

```ts run
const input = subtract(
  subtract(
    add(power("x", 3), multiply.implicit(2, power("x", 2))),
    multiply.implicit(9, "x"),
  ),
  18,
);
factor(input);
```

### A difference of squares twice

```ts run
const input = subtract(power("x", 4), 1);
factor(input);
```

x⁴ − 1 is (x² − 1)(x² + 1), and x² − 1 is another difference of squares.

### Both sides of an equation

```ts run
const input = eq(
  subtract(power("x", 2), 9),
  add(power("x", 2), multiply.implicit(5, "x"), 6),
);
factor(input);
```

### One side, with at

```ts run
const input = eq(
  subtract(power("x", 2), 9),
  add(power("x", 2), multiply.implicit(5, "x"), 6),
);
factor(input, { at: ["operands", 1] });
```

`at` is a path to the part to factor. This one leads to the equation's right side, so the left side stays as it is.

### Prime

```ts run
const input = add(power("x", 2), 1);
factor(input);
```

This can't be factored using whole numbers, so the same object comes back.

## Cancelling

`cancel` simplifies fractions, so (x² − 1)/(x − 1) becomes x + 1. It factors the top and bottom completely, as `factor` does, and removes what they share. The result is left in factored form.

Factors that are opposites cancel too, such as 1 − x and x − 1, which leave −1.

### A monomial

```ts run
const input = divide(power("x", 2), "x");
cancel(input);
```

### A difference of squares

```ts run
const input = divide(subtract(power("x", 2), 1), subtract("x", 1));
cancel(input);
```

### Two trinomials

```ts run
const input = divide(
  add(subtract(power("x", 2), multiply.implicit(5, "x")), 6),
  subtract(power("x", 2), 4),
);
cancel(input);
```

x² − 5x + 6 is (x − 2)(x − 3) and x² − 4 is (x − 2)(x + 2), so x − 2 cancels.

### Opposite factors

```ts run
const input = divide(subtract(1, "x"), subtract("x", 1));
cancel(input);
```

1 − x is −(x − 1), so they cancel to −1.

### A sign left over

```ts run
const input = divide(subtract("x", 1), power(grouped(subtract(1, "x")), 2));
cancel(input);
```

x − 1 cancels with one of the two factors of 1 − x on the bottom. That leaves a minus sign, which goes on the top.

### Numbers

```ts run
const input = divide(
  multiply.implicit(6, "x"),
  multiply.implicit(4, power("x", 2)),
);
cancel(input);
```

The numbers are reduced to lowest terms along with the variables.

### A sum of cubes

```ts run
const input = divide(
  add(power("x", 3), 1),
  add(subtract(power("x", 2), "x"), 1),
);
cancel(input);
```

x³ + 1 factors into (x + 1)(x² − x + 1), so the bottom cancels completely.

### Two variables

```ts run
const input = divide(
  subtract(power("x", 2), power("y", 2)),
  subtract("x", "y"),
);
cancel(input);
```

### Atoms

```ts run
const input = divide(
  multiply.implicit("x", call.bare(constants.sin, "x")),
  multiply.implicit(power("x", 2), call.bare(constants.sin, "x")),
);
cancel(input);
```

sin x can't be broken down any further, so it cancels as if it were a variable.

### Nothing in common

```ts run
const input = divide(add("x", 1), add("x", 2));
cancel(input);
```

The top and bottom share the variable x, but no factor, so the fraction comes back unchanged.

### Inside an expression

```ts run
const input = add(1, divide(power("x", 2), "x"));
cancel(input);
```

Every fraction in the expression is simplified, starting with the innermost. To simplify only one, pass its path as `at`.

### Cancelling widens the domain

```ts run
const input = divide(power("x", 2), "x");
[cancel(input), ...restrictions(input, {}, "x")];
```

x²/x has no value at 0, but x does, so cancelling loses that detail. Call `restrictions` on the original to find out which values it rules out.

## Differentiating

`differentiate` finds the derivative of an expression with respect to a variable. It knows the sum, product, quotient, power and chain rules, and the derivatives of the built-in functions such as sin and ln. The result is tidied up, but not factored, and its fractions aren't cancelled.

Other letters are treated as constants. In an equation they're treated as depending on the variable instead, as in implicit differentiation. Use the `dependent` option to say which ones do.

If you leave out the variable, `differentiate` works out the derivatives that are already written in the math, such as d/dx x³. `compileFloat`, `evaluateExact` and `evaluationProblems` do that for you, so you can evaluate math with derivatives in it directly.

### A polynomial

```ts run
const input = add(
  subtract(add(power("x", 3), multiply.implicit(2, power("x", 2))), "x"),
  7,
);
differentiate(input, "x");
```

### The chain rule

```ts run
const input = power(add(power("x", 2), 1), 3);
differentiate(input, "x");
```

This is 3(x² + 1)² times the derivative of the inside, 2x, with the numbers multiplied together in front.

### The product rule

```ts run
const input = multiply.implicit(power("x", 2), call.bare(constants.sin, "x"));
differentiate(input, "x");
```

Each term has the derivative of one factor, in the place where that factor was.

### The quotient rule

```ts run
const input = divide(add(power("x", 2), 1), subtract("x", 1));
differentiate(input, "x");
```

The top of the result is multiplied out, with its like terms combined.

### A known function, inside another

```ts run
const input = call(constants.sin, power("x", 2));
differentiate(input, "x");
```

### A logarithm

```ts run
const input = call(constants.ln, add(power("x", 2), 1));
differentiate(input, "x");
```

### x to the x

```ts run
const input = power("x", "x");
differentiate(input, "x");
```

The variable is in both the base and the exponent, so xˣ is differentiated as e^(x ln x).

### Numbers reduced

```ts run
const input = sqrt(add(power("x", 2), 1));
differentiate(input, "x");
```

The chain rule gives 2x/(2√(x² + 1)), and the 2s cancel.

### A defined function

```ts run
const input = call(symbol("f"), multiply.implicit(3, "x"));
differentiate(input, "x", { scope: { f: lambda(["t"], power("t", 2)) } });
```

The scope says what f is, here f(t) = t². So f(3x) is 9x², and its derivative is 18x.

### A function with no definition

```ts run
const input = call(symbol("f"), power("x", 2));
differentiate(input, "x");
```

Nothing says what f is, so the chain rule leaves its derivative as f′.

### Other symbols are constants

```ts run
const input = multiply.implicit("a", power("x", 2));
differentiate(input, "x");
```

a doesn't depend on x, so it's treated like a number.

### Implicit differentiation

```ts run
const input = eq(add(power("x", 2), power("y", 2)), 25);
differentiate(input, "x");
```

Both sides of the equation are differentiated. y is assumed to depend on x, so its derivative is written as dy/dx.

### A parameter in an equation

```ts run
const input = eq("y", multiply.implicit("a", "x"));
differentiate(input, "x", { dependent: ["y"] });
```

In an equation, a would be assumed to depend on x, as y does. Listing only y as `dependent` keeps a constant.

### Carrying out a derivative

```ts run
const input = derivative(power("x", 3), "x", "x");
differentiate(input);
```

With no variable given, the derivative written in the math is worked out. This one is a second derivative.

### A function's derivative

```ts run
const input = call(functionDerivative(symbol("f")), 2);
differentiate(input, { scope: { f: lambda(["t"], power("t", 3)) } });
```

The scope says that f(t) = t³, so f′(2) is 3 · 2².

### dy/dx stays as written

```ts run
const input = derivative("y", "x");
differentiate(input);
```

Nothing says what y is, so dy/dx is left as it is.

### A sum over an index

```ts run
const input = summation(
  divide(power("x", "n"), factorial("n")),
  "n",
  0,
  constants.infinity,
);
differentiate(input, "x");
```

Each term of the sum is differentiated. The first term here is a constant, whose derivative is 0, so the new sum starts at 1.

### Evaluating a derivative

```ts run
const input = derivative(power("x", 3), "x");
const slope = compileFloat(input, {}, "x");
[1, 2, 3].map(slope);
```

You don't have to differentiate first. `compileFloat` does it, and gives you a function for the slope at any x.

### Restrictions see through it

```ts run
const input = derivative(call.bare(constants.ln, "x"), "x");
restrictions(input, {}, "x");
```

The derivative of ln x is 1/x, which needs x ≠ 0. But ln x only has a value where x > 0, so its derivative does too.

### No derivative

```ts run throws
const input = factorial("x");
differentiate(input, "x");
```

`differentiate` throws an error when it has no rule for something. It has none for factorials, and none for limits yet.

## Limits

`findLimit` finds what an expression approaches as a variable gets closer to a point, or goes to infinity. It can approach from both sides or only one.

It works as you would by hand. It puts the point in, and where that gives 0/0 or ∞/∞, it cancels common factors or uses L'Hôpital's rule. The answer is exact when these rules can find it. When they can't, it's estimated from nearby values and marked as approximate. When there's no limit, `problem` says why.

It also works out limits that are already written in the math. `compileFloat`, `evaluateExact` and `evaluationProblems` do that for you.

### By putting the point in

```ts run
const input = power("x", 2);
findLimit(input, "x", 3).value;
```

Nothing goes wrong at x = 3, so the limit is just the value there.

### A hole, by cancelling

```ts run
const input = divide(subtract(power("x", 2), 1), subtract("x", 1));
findLimit(input, "x", 1).value;
```

Putting in 1 gives 0/0. Cancelling x − 1 leaves x + 1, which is 2 there.

### sin x / x

```ts run
const input = divide(call.bare(constants.sin, "x"), "x");
findLimit(input, "x", 0).value;
```

Putting in 0 gives 0/0. L'Hôpital's rule turns this into cos x / 1, which is 1 at 0.

### L'Hôpital twice

```ts run
const input = divide(subtract(1, call.bare(constants.cos, "x")), power("x", 2));
findLimit(input, "x", 0).value;
```

Using the rule once still gives 0/0, so it's used again.

### 0 · ∞

```ts run
const input = multiply.implicit("x", call.bare(constants.ln, "x"));
findLimit(input, "x", 0, { side: "right" }).value;
```

Near 0, x goes to 0 while ln x goes to −∞. The product is rewritten as ln x / (1/x), so that L'Hôpital's rule applies.

### 1^∞

```ts run
const input = power(add(1, divide(1, "x")), "x");
findLimit(input, "x", constants.infinity).value;
```

This is rewritten as e^(x ln(1 + 1/x)). Its exponent goes to 1, so the limit is e.

### A rational function at ∞

```ts run
const input = divide(
  add(multiply.implicit(3, power("x", 2)), 1),
  subtract(multiply.implicit(2, power("x", 2)), "x"),
);
findLimit(input, "x", constants.infinity).value;
```

The bottom goes to ∞ − ∞, which could be anything. Taking 2x² out of it settles that.

### Growth rates

```ts run
const input = divide(power(constants.e, "x"), power("x", 2));
findLimit(input, "x", constants.infinity).value;
```

eˣ grows faster than any power of x, so this goes to infinity.

### An exact value

```ts run
const input = call.bare(constants.arctan, "x");
findLimit(input, "x", constants.infinity).value;
```

The limit is given exactly, and not as a decimal.

### Bounded over growing

```ts run
const input = divide(call.bare(constants.sin, "x"), "x");
findLimit(input, "x", constants.infinity).value;
```

sin x never settles down, but it stays between −1 and 1. Dividing it by something that keeps growing gives 0.

### From one side

```ts run
const input = divide(1, "x");
[
  findLimit(input, "x", 0, { side: "left" }).value,
  findLimit(input, "x", 0, { side: "right" }).value,
];
```

`side` says which side to approach from. 1/x goes to −∞ from the left and to ∞ from the right.

### Sides that differ

```ts run
const input = divide(abs("x"), "x");
findLimit(input, "x", 0).problem;
```

This is −1 to the left of 0 and 1 to the right, so it has no limit there. The problem includes the limit from each side.

### No value on one side

```ts run
const input = sqrt("x");
findLimit(input, "x", 0).problem;
```

√x has no value to the left of 0, so there's no limit from both sides. From the right, the limit is 0.

### Oscillating

```ts run
const input = call(constants.sin, divide(1, "x"));
findLimit(input, "x", 0).problem;
```

Close to 0, sin(1/x) swings between −1 and 1 faster and faster, and never settles on a value.

### Estimated

```ts run
const input = subtract(sqrt(add(power("x", 2), "x")), "x");
findLimit(input, "x", constants.infinity).value;
```

This is ∞ − ∞, and the rules can't settle it here. It's estimated by trying large values of x, so the result is an approximate number.

### A written limit

```ts run
const input = limit(divide(call.bare(constants.sin, "x"), "x"), "x", 0);
findLimit(input).value;
```

The limit is already in the math, so you don't need to pass a variable or a point.

### Evaluating a written limit

```ts run
const input = limit(power("t", 2), "t", "x");
const f = compileFloat(input, {}, "x");
[1, 2, 3].map(f);
```

The limit of t² as t approaches x is x². `compileFloat` works that out, and gives you a function for its value at any x.

### A limit with no value

```ts run
const input = limit(divide(1, "t"), "t", 0);
evaluationProblems(input);
```

1/t goes to −∞ on one side of 0 and to ∞ on the other, so there's nothing to evaluate. `evaluationProblems` reports that.

## Integrals

`integrate` integrates an expression with respect to a variable.

- **Without bounds**, it finds an antiderivative, and adds a constant of integration. It uses the methods of a calculus course: a table of integrals, substitution, integration by parts, partial fractions, and rules for powers of trig functions. It checks each answer by differentiating it, so it may find no answer, but it never gives a wrong one.
- **With `from` and `to`**, it finds a definite integral. The bounds can be infinite. If it can't find an antiderivative, it estimates the value.

When there's no answer, `problem` says why.

It also works out integrals that are already written in the math. `compileFloat`, `evaluateExact` and `evaluationProblems` do that for you.

### A polynomial

```ts run
const input = add(
  multiply.implicit(3, power("x", 2)),
  multiply.implicit(2, "x"),
  1,
);
integrate(input, "x").value;
```

### The constant of integration

```ts run
const input = power("x", 2);
integrate(input, "x").constant;
```

C is an ordinary symbol. It's also returned on its own, so your code can find it in the answer.

### A fresh constant

```ts run
const input = multiply.implicit("C", "x");
const { value, constant } = integrate(input, "x");
[value, constant];
```

The expression already uses C, so the constant is named C₁ instead.

### Without a constant

```ts run
const input = power("x", 2);
integrate(input, "x", { constant: false }).value;
```

Pass `constant: false` to leave out the constant. The examples below do this to keep their answers short.

### 1/x

```ts run
const input = divide(1, "x");
integrate(input, "x", { constant: false }).value;
```

The answer is ln|x|, with absolute value bars, so that it's right for negative values of x too.

### A linear inside

```ts run
const input = call.bare(constants.cos, multiply.implicit(3, "x"));
integrate(input, "x", { constant: false }).value;
```

### Substitution

```ts run
const input = multiply.implicit("x", power(constants.e, power("x", 2)));
integrate(input, "x", { constant: false }).value;
```

This uses u = x², which makes x dx equal to du/2.

### Substitution for a log

```ts run
const input = divide(call.bare(constants.ln, "x"), "x");
integrate(input, "x", { constant: false }).value;
```

### By parts

```ts run
const input = multiply.implicit("x", call.bare(constants.ln, "x"));
integrate(input, "x", { constant: false }).value;
```

### Parts that come back around

```ts run
const input = multiply.implicit(
  power(constants.e, "x"),
  call.bare(constants.sin, "x"),
);
integrate(input, "x", { constant: false }).value;
```

Integrating by parts twice leads back to the same integral, so the equation is solved for it.

### Partial fractions

```ts run
const input = divide(add("x", 1), subtract(add(power("x", 2), "x"), 2));
integrate(input, "x", { constant: false }).value;
```

The fraction is split into two simpler ones, over x − 1 and x + 2, which are integrated separately.

### A quadratic with no real roots

```ts run
const input = divide(1, add(power("x", 2), multiply.implicit(2, "x"), 5));
integrate(input, "x", { constant: false }).value;
```

### A power of a trig function

```ts run
const input = power.onFunction(call.bare(constants.sin, "x"), 3);
integrate(input, "x", { constant: false }).value;
```

### sec³

```ts run
const input = power.onFunction(call.bare(constants.sec, "x"), 3);
integrate(input, "x", { constant: false }).value;
```

### No antiderivative

```ts run
const input = power(constants.e, power("x", 2));
integrate(input, "x").problem;
```

No combination of the usual functions has e^(x²) as its derivative.

### A piecewise function

```ts run
const input = piecewise([[1, gt("x", 0)]], 0);
integrate(input, "x", { from: -1, to: 1 }).value;
```

Each case is integrated over the part of the range where it applies. This only works with bounds: without them, a piecewise function gives no answer.

### Definite

```ts run
const input = power("x", 2);
integrate(input, "x", { from: 0, to: 1 }).value;
```

### An exact value that isn't a rational

```ts run
const input = divide(1, "x");
integrate(input, "x", { from: 1, to: 2 }).value;
```

The answer is given exactly, as a logarithm, and not as a decimal.

### Symbols for bounds

```ts run
const input = symbol("x");
integrate(input, "x", { from: "a", to: "b" }).value;
```

The bounds can be letters or expressions, and the answer is written in terms of them.

### To ∞

```ts run
const input = divide(1, power("x", 2));
integrate(input, "x", { from: 1, to: constants.infinity }).value;
```

This is an improper integral. It's worked out as a limit, as the upper bound goes to infinity.

### Over the whole line

```ts run
const input = divide(1, add(1, power("x", 2)));
integrate(input, "x", {
  from: negate(constants.infinity),
  to: constants.infinity,
}).value;
```

### Diverging

```ts run
const input = divide(1, power("x", 2));
integrate(input, "x", { from: -1, to: 1 }).problem;
```

1/x² goes to infinity at 0, which is between the bounds, and the area under it is infinite.

### No values

```ts run
const input = sqrt("x");
integrate(input, "x", { from: -2, to: -1 }).problem;
```

√x has no real value anywhere between −2 and −1.

### Estimated

```ts run
const input = power(constants.e, power("x", 2));
integrate(input, "x", { from: 0, to: 1 }).value;
```

There's no antiderivative to use, so the area is estimated numerically. The result is an approximate number.

### A written integral

```ts run
const input = integral(power("x", 2), "x", 0, 3);
integrate(input).value;
```

The variable and the bounds are already in the math, so you don't need to pass them.

### Integrals inside

```ts run
const input = integral(integral(multiply.implicit("x", "y"), "x"), "y");
integrate(input).value;
```

The inner integral is worked out first. Only the outer one adds a constant.

### Evaluating a written integral

```ts run
const input = integral(power("t", 2), "t", 0, "x");
const f = compileFloat(input, {}, "x");
[1, 2, 3].map(f);
```

The integral of t² from 0 to x is x³/3. `compileFloat` works that out, and gives you a function for its value at any x.

### An indefinite integral has no value

```ts run
const input = integral(power("x", 2), "x");
evaluationProblems(input);
```

Without bounds, an integral is a family of functions and not a number, so it can't be evaluated.

## Evaluating

These functions find the value of an expression. If it has variables, you pass their values in a scope, which is an object such as `{ x: 2 }`.

- `evaluateExact` gives the value as a struct, for showing to people. It's exact where possible, as with 1/3, √2 or π/2, and is an approximate number otherwise. Exact values are always written in the same way, so √8 comes back as 2√2.
- `evaluateFloat` gives an ordinary JavaScript number, for calculating with.
- `compileFloat` turns an expression into a fast JavaScript function, for evaluating it at many points, as in a graph.
- `evaluationProblems` says why an expression has no value, such as a variable that's missing from the scope. You can check once, and then evaluate as often as you need.

### Exactly

```ts run
const input = add(fraction(1, 3), fraction(2, 3), divide("x", 4));
evaluateExact(input, { x: 2 });
```

The fractions are added without rounding, so 1/3 + 2/3 is exactly 1.

### Beyond floating point

```ts run
const input = add(power(10, 20), 1);
evaluateExact(input);
```

An ordinary JavaScript number can't hold 10²⁰ + 1, but an exact number can be any size.

### Exact roots

```ts run
const input = add(sqrt(fraction(4, 9)), power(-8, fraction(1, 3)));
evaluateExact(input);
```

A root is exact when the answer is a fraction or a whole number. An odd root of a negative number is real, so the cube root of −8 is −2.

### Numbers in the scope

```ts run
const input = multiply("x", 3);
evaluateExact(input, { x: 0.1 });
```

A number in the scope means what it looks like, so 0.1 is exactly 1/10. JavaScript itself stores 0.1 as a slightly different number.

### π and square roots

```ts run
const input = add(
  multiply(sqrt(2), sqrt(8)),
  call(constants.sin, divide(constants.pi, 4)),
  multiply(fraction(-1, 2), constants.pi),
);
evaluateExact(input);
```

Fractions of π and square roots stay exact too. Here √2·√8 is 4, sin(π/4) is √2/2, and −½π is −π/2.

### Inexact values

```ts run
const input = add(1, root(2, 3));
evaluateExact(input);
```

Other values, such as a cube root, e or sin 1, come back as an approximate number. So does an exact value that's too large to work out. They have at most 15 significant digits, which is about as many as a JavaScript number can be trusted for.

### No real value

```ts run
const input = divide(1, subtract(2, 2));
evaluateExact(input);
```

The result is `undefined` when there's no real value, as when dividing by 0.

### In floating point

```ts run
const input = add(1, sqrt(2));
evaluateFloat(input);
```

Use this when your code needs to calculate with the value instead of showing it.

### Constants and functions

```ts run
const input = call(constants.sin, divide(constants.pi, 6));
evaluateFloat(input);
```

Angles are always in radians.

### Infinity

```ts run
const input = divide(-1, 0);
evaluateFloat(input);
```

Dividing by 0 gives `Infinity` or `-Infinity`, as in JavaScript. Where there's no real value, such as √−1, the result is `NaN`.

### Definitions in the scope

```ts run
const input = call(symbol("f"), "a");
evaluateFloat(input, {
  a: add("b", 1),
  b: 2,
  f: lambda(["x"], power("x", 2)),
});
```

Values in the scope can be math as well as numbers. Give a variable an expression, and a function a lambda.

### At many points

```ts run
const input = divide(1, "x");
const f = compileFloat(input, {}, "x");
[-2, -1, 0, 1, 2].map(f);
```

The expression is prepared once, and the function you get back works in plain JavaScript numbers. It's fast enough to call hundreds of times for every frame of a graph.

### Several variables

```ts run
const input = subtract("x", "y");
const f = compileFloat(input, {}, ["x", "y"]);
[f(5, 2), f(2, 5)];
```

If you pass a list of variables, the function takes their values in the same order.

### What's missing from the scope

```ts run
const input = add("a", call(symbol("f"), "x"));
evaluationProblems(input, {}, { variables: ["x"] });
```

Nothing says what a or f is. Use `variables` to list the names that will get their values later, as x would when you compile this, so they aren't reported.

### Circular definitions and wrong arity

```ts run
const input = add("a", call(symbol("f"), 1, 2));
evaluationProblems(input, {
  a: add("b", 1),
  b: symbol("a"),
  f: lambda(["x"], "x"),
});
```

This finds two problems. a is defined using b, which is defined using a. And f takes one argument, but it's given two.

### Sums and products over an index

```ts run
const input = summation(divide(1, "n"), "n", 1, 4);
evaluateExact(input);
```

The terms are added one at a time. The start and end have to be whole numbers, with at most 10,000 terms.

### A graph of a sum

```ts run
const input = summation(divide(power("x", "n"), factorial("n")), "n", 0, "k");
const f = compileFloat(input, { k: 10 }, "x");
[0, 1, 2].map(f);
```

You can evaluate a sum at many values of x, as you would any other expression. The variable can be in the terms, or in where the sum starts or ends.

### A sum to infinity

```ts run
const input = summation(divide(1, power(2, "n")), "n", 0, constants.infinity);
evaluateExact(input);
```

Each term here is half of the one before, which makes this a geometric sum. Its value is the first term divided by 1 minus that ratio.

### A sum to infinity that diverges

```ts run
const input = summation(power(2, "n"), "n", 0, constants.infinity);
evaluationProblems(input);
```

Each term is twice the one before, so the total grows forever. A geometric sum only has a value when its ratio is between −1 and 1.

### A sum to infinity that isn't geometric

```ts run
const input = summation(divide(1, power("n", 2)), "n", 1, constants.infinity);
evaluationProblems(input);
```

This sum does have a value, but only geometric sums to infinity are supported so far. Others are reported as a problem, and never estimated.

### A piecewise function

```ts run
const input = piecewise(
  [
    [negate("x"), lt("x", 0)],
    [sqrt("x"), le("x", 4)],
  ],
  2,
);
[-3, 2, 9].map((x) => evaluateExact(input, { x }));
```

The first case whose condition is true gives the value. The last argument of `piecewise`, here 2, is the value when none of them is.

### A piecewise function with an undefined condition

```ts run
const input = piecewise([
  [1, gt(divide(1, "x"), 0)],
  [2, eq("x", 0)],
]);
evaluateExact(input, { x: 0 });
```

At x = 0, 1/x has no value, so the condition 1/x > 0 doesn't count as true. The next case is tried instead.

### A piecewise function with no case that holds

```ts run
const f = compileFloat(piecewise([[power("x", 2), gt("x", 0)]]));
[2, -2].map(f);
```

There's no case for x = −2 and no value for “otherwise”, so the result is `NaN`.

### Not a number

```ts run
const input = eq("x", 1);
evaluationProblems(input, { x: 1 });
```

Only an expression with a single real value can be evaluated. Equations, sets, i and anything with ± don't have one.

### Why there's no exact value

```ts run
const input = add(1, root(2, 3));
evaluationProblems(input, {}, { exact: true });
```

Pass `exact: true` to also find out what keeps a value from being exact. Here it's the cube root of 2, which can only be given as an approximate number.

### Naming subscripted symbols

```ts run
const input = symbol("x", 1);
symbolKey(input);
```

A scope is an object, so each variable needs a string as its key. `symbolKey` gives you the right one for any symbol, such as x₁.

## Testing relations

`holds` tells you whether an equation or inequality is true. If it has variables, you pass their values in a scope, which is an object such as `{ x: 2 }`. The result is `true`, `false`, or `undefined` when there's no way to tell, such as when a variable has no value.

`compileHolds` turns an equation or inequality into a fast function, for testing it at many points.

### An inequality

```ts run
const input = lt(power("x", 2), 5);
holds(input, { x: 2 });
```

### At the boundary

```ts run
const input = ge("y", power("x", 2));
[holds(input, { x: 2, y: 4 }), holds(gt("y", power("x", 2)), { x: 2, y: 4 })];
```

Both sides are equal here, so ≥ is true and > is false.

### Exactly

```ts run
const input = eq(add(decimal("0.1"), decimal("0.2")), decimal("0.3"));
holds(input);
```

Values are compared exactly when possible, so this is true. In JavaScript, `0.1 + 0.2 === 0.3` is false.

### Irrational sides

```ts run
const input = eq(power(sqrt(2), 2), 2);
holds(input);
```

When the sides can't be compared exactly, they're compared as JavaScript numbers, and count as equal if they agree to about 12 significant digits. That way small rounding errors don't matter.

### A chain

```ts run
const input = chain(1, "lt", "x", "le", 3);
[0, 1, 2, 3, 4].map((x) => holds(input, { x }));
```

A chain is true when every comparison in it is, so x has to be more than 1 and at most 3.

### A system

```ts run
const input = system(gt("x", 0), lt("y", "x"));
holds(input, { x: 2, y: 1 });
```

A system is true when every relation in it is.

### Definitions in the scope

```ts run
const input = lt(call(symbol("f"), "a"), 10);
holds(input, {
  a: add("b", 1),
  b: 2,
  f: lambda(["x"], power("x", 2)),
});
```

Values in the scope can be math as well as numbers. Give a variable an expression, and a function a lambda.

### Can't be told

```ts run
const input = gt(divide(1, "x"), 0);
holds(input, { x: 0 });
```

The result is `undefined` because 1/x has no value at 0. To find out why there's no answer, call `evaluationProblems` on each side.

### At many points

```ts run
const input = gt(multiply.implicit("x", "y"), 1);
const inside = compileHolds(input, {}, ["x", "y"]);
[inside(2, 1), inside(-2, -1), inside(-2, 1), inside(0, 5)];
```

`compileHolds` is made for jobs like shading a region of a graph, where you test a lot of points. It compares ordinary JavaScript numbers only, and the result is `undefined` where a side isn't finite, such as 1/0.

## Domains

These functions find where an expression has a value, and what happens at the places where it doesn't.

- `restrictions` lists the conditions a variable has to meet, such as x ≠ 0 for 1/x.
- `domain` combines those conditions into one set: all the values where the expression can be worked out.
- `specialPoints` looks at each place where the expression stops having a value, and says what a graph does there. It might have a hole, run off to infinity (a pole), jump, end (an edge), or have a single point on its own.

To draw a curve that's cut at the right places, see [Graphing](/reference/compute/examples/graphing), which does this for you.

### Restrictions

```ts run
const input = divide(sqrt("x"), subtract("x", 2));
restrictions(input, {}, "x");
```

The bottom of a fraction can't be 0, and a number under a square root can't be negative. Logarithms, inverse sines and cosines, tan, and negative or fractional powers have conditions too.

### As written

```ts run
const input = divide(power("x", 2), "x");
restrictions(input, {}, "x");
```

x²/x simplifies to x, but the expression as it's written still has no value at 0.

### Through definitions

```ts run
const input = call(symbol("f"), multiply.implicit(2, "x"));
restrictions(input, { f: lambda(["t"], divide(1, "t")) }, "x");
```

The scope says that f(t) = 1/t, so f(2x) has no value where 2x is 0.

### Trigonometric

```ts run
const input = call(constants.tan, "x");
restrictions(input, {}, "x");
```

tan x is sin x / cos x, so it has no value where cos x is 0.

### The domain

```ts run
const input = sqrt(divide(3, "x"));
domain(input, {}, "x");
```

The conditions are x ≠ 0 and 3/x ≥ 0. Both are true for every positive x, which is the interval in `set`.

### A domain in pieces

```ts run
const input = divide(1, sqrt(subtract(power("x", 2), 4)));
domain(input, {}, "x");
```

A domain can have several parts. They're given in order, from lowest to highest.

### A domain that can't be listed

```ts run
const input = call(constants.tan, "x");
domain(input, {}, "x");
```

tan x has no value at π/2, 3π/2 and so on forever, so the domain has too many parts to list. There's no `set`, and `problem` says why.

### A domain with a parameter

```ts run
const input = divide(1, subtract("x", "a"));
domain(input, { a: 2 }, "x");
```

The scope gives a the value 2, so the condition x − a ≠ 0 becomes x ≠ 2.

### A parameter without a value

```ts run
const input = divide(1, subtract("x", "a"));
domain(input, {}, "x");
```

The answer depends on a, and the scope doesn't say what it is. The problem is of kind `otherSymbols`.

### A hole

```ts run
const input = divide(subtract(power("x", 2), 1), subtract("x", 1));
specialPoints(input, {}, "x", -10, 10).points;
```

There's no value at 1, but the curve approaches 2 from both sides. `left` and `right` are the values it approaches from each side.

### Poles

```ts run
const input = divide(1, "x");
specialPoints(input, {}, "x", -10, 10).points;
```

1/x runs off to infinity at 0. `left` and `right` say which way it goes on each side.

### Edges

```ts run
const input = sqrt(subtract(power("x", 2), 4));
specialPoints(input, {}, "x", -10, 10).points;
```

The curve ends at −2 and 2, with nothing between them. `value` is its value at the end itself, and only the side the curve is on has a limit.

### A jump

```ts run
const input = divide(abs("x"), "x");
specialPoints(input, {}, "x", -10, 10).points;
```

The value is −1 just to the left of 0 and 1 just to the right.

### Endlessly many

```ts run
const input = call(constants.tan, "x");
specialPoints(input, {}, "x", -5, 5).points.map((p) => p.exact);
```

tan x has a pole at every π/2 + kπ, and the ones in the range are listed. `exact` gives each place as a struct, with no rounding.

### Unsolved

```ts run
const input = call(constants.tan, power("x", 3));
specialPoints(input, {}, "x", -5, 5).unsolved;
```

There are too many of these points in the range to list, or no way to solve for them. The condition they come from is returned in `unsolved` instead. When you draw the curve, `compileCurve` searches for them.

## Graphing

These functions turn math into points, lines and triangles that you can draw. They find holes, jumps and asymptotes, so a graph doesn't draw a line across a gap. If you only need a picture of a graph, the graph package's `graphImage` makes one for you.

Pick a function by what you're drawing:

- `compileCurve` is for a curve, such as y = x².
- `compileSurface` is for a surface in 3D, such as z = x + y.
- `compileRegion` is for an inequality in two variables, or an equation that isn't solved for y, such as x² + y² = 9.
- `compileSolid` is for an inequality or equation in three variables.
- `compileSet` is for a set of numbers on a number line.

Each one does the slow work once and returns a function. You call that function with the range in view and how closely to space the points, again and again as the view changes.

`compileKeyPoints` finds the points on a curve worth marking, such as where it crosses an axis. `compileEquationKeyPoints` does the same for an equation's curve.

A few unusual graphs, such as $(-2)^x$, are made of separate points packed closely together instead of a line. `denseBranches`, `compileDenseShare`, `compileDenseSurface` and `compileDenseSolid` are for those, and most apps don't need them.

### Sampling a curve

```ts run
const input = power("x", 2);
const sample = compileCurve(input, {}, "x");
sample({ x: [-2, 2] }, 1).pieces;
```

The function that `compileCurve` returns takes a range and the space between points. Each piece is a line to draw without lifting the pen, and `t` and `v` are the x and y of each point.

### Sampling again

```ts run
const input = power("x", 2);
const sample = compileCurve(input, {}, "x");
[sample({ x: [0, 1] }, 0.5), sample({ x: [10, 11] }, 0.5)].map(
  ({ pieces }) => pieces[0],
);
```

You only compile once. When someone pans or zooms, call the same function with the new range.

### Too many waves to sample

```ts run
const input = call(constants.cos, power(2, "x"));
const sample = compileCurve(input, {}, "x");
const { bands } = sample({ x: [0, 20] }, 0.02);
bands.map((band) => [band[0], band.at(-1)]);
```

Here the curve goes up and down faster than the points can follow, so joining them would draw a pattern that isn't there. You get a band to fill in instead, from the lowest to the highest the curve goes at each place. The rest of the curve is still in `pieces`.

### Where a curve stops

```ts run
const input = sqrt("x");
const sample = compileCurve(input, {}, "x");
const { pieces } = sample({ x: [-1, 1] }, 0.25);
pieces.map((piece) => piece.map(({ t, v }) => [t, v]));
```

√x starts at exactly (0, 0), even if none of the evenly spaced points land there.

### Running off to infinity

```ts run
const input = divide(1, "x");
const sample = compileCurve(input, {}, "x");
const { pieces, asymptotes } = sample({ x: [-1, 1] }, 0.25);
const [left, right] = pieces;
const ends = [left.at(-1), right[0]].map(({ t, v }) => [t, v]);
[ends, asymptotes];
```

Next to a vertical asymptote, a piece ends at `Infinity` or `-Infinity`, depending on which way it goes. The asymptote itself is listed in `asymptotes`.

### Holes and dots

```ts run
const input = divide(call(constants.sin, "x"), call(constants.sin, "x"));
const sample = compileCurve(input, {}, "x");
const { holes } = sample({ x: [-4, 4] }, 0.1);
holes.map(({ t, v }) => [t, v]);
```

Draw `holes` as open circles. The ends of a curve and points on their own are listed in `dots`, to draw as filled circles.

### Searching

```ts run
const input = call(constants.tan, power("x", 3));
const sample = compileCurve(input, {}, "x");
const { pieces } = sample({ x: [1, 1.3] }, 0.01);
pieces.map((piece) => piece.at(-1));
```

There's no exact solution for where this curve breaks, so it's found by searching between the points. Such a break is only estimated, so it isn't listed in `asymptotes`. A search can miss holes, and breaks where the curve grows very slowly, as a logarithm does.

### Key points

```ts run
const input = subtract(subtract(power("x", 2), multiply.implicit(2, "x")), 3);
const keyPoints = compileKeyPoints(input, {}, "x");
keyPoints({ x: [-5, 5] }, 0.1).map(({ kinds, t, v }) => ({ kinds, t, v }));
```

These are the points to mark on a graph: where the curve crosses an axis, and where it turns around. When a point can be found exactly, `exactT` and `exactV` give it as structs.

### Key points of an equation that can't be solved

$$x^3 + y^3 = 3xy$$

```ts run
const input = eq(
  add(power("x", 3), power("y", 3)),
  multiply.implicit(3, "x", "y"),
);
const keyPoints = compileEquationKeyPoints(input, {}, ["x", "y"]);
keyPoints({ x: [-3, 3], y: [-3, 3] }, 0.1).map(({ zeros, turns }) => ({
  zeros,
  turns,
}));
```

This curve can't be written as y = … or x = …, but its key points can still be found. It crosses both axes at the origin, and its loop has a highest point and a rightmost point.

### Sampling a region

$$ x < y \le 1 $$

```ts run
const input = chain("x", "lt", "y", "le", 1);
const sample = compileRegion(input, {}, ["x", "y"]);
const { triangles, sides } = sample({ x: [-2, 2], y: [-2, 2] }, 0.5);
[triangles.length > 0, sides.map((side) => side.included)];
```

The function that `compileRegion` returns takes a range for each variable and the space between points. Fill the triangles, and draw each side as a line: solid if it's `included`, like the one at y = 1, and dashed if it isn't, like the one along y = x.

### A region that can't be solved

$$ \sin(xy) > 0 $$

```ts run
const input = gt(call(constants.sin, multiply("x", "y")), 0);
const sample = compileRegion(input, {}, ["x", "y"]);
const { sides } = sample({ x: [1, 2], y: [1, 2] }, 0.25);
const [x, y] = sides[0].line[0];
(x * y).toFixed(5);
```

This can't be solved for x or y, so the edge is found by searching between points for where the inequality stops being true. Every point on this side has xy = π. Details smaller than the space between points can be missed.

### An equation that can't be solved

$$x^3 + y^3 = 3xy$$

```ts run
const input = eq(
  add(power("x", 3), power("y", 3)),
  multiply.implicit(3, "x", "y"),
);
const sample = compileRegion(input, {}, ["x", "y"]);
sample({ x: [-3, 3], y: [-3, 3] }, 0.5).sides;
```

`compileRegion` draws equations too, without solving them for y. An equation has nothing to fill, so its curve is given as `sides`.

### Lines too close together

```ts run
const input = eq(
  call(constants.sin, add(power("x", 2), power("y", 2))),
  call(constants.cos, multiply("x", "y")),
);
const sample = compileRegion(input, {}, ["x", "y"]);
sample({ x: [100, 101], y: [100, 101] }, 0.25).areas;
```

These lines are closer together than the points can show, so tracing them would draw a pattern that isn't there. You get areas to fill in instead, each given by two opposite corners. Everywhere else, the lines are in `sides`.

### Which way lines too close together go

```ts run
const difference = add("x", multiply(-1, "y"));
const input = eq(
  add("x", "y"),
  call(constants.sin, multiply(1000, difference)),
);
const sample = compileRegion(input, {}, ["x", "y"]);
const ranges = { x: [-1, 1], y: [-1, 1] };
const { grain } = sample(ranges, 0.1, { long: 0.2, past: 0 });
[grain!.positions.length / 2, grain!.phases.length, grain!.shares.length];
```

These lines are too close together to see, but you can draw wider ones that run in the same direction. `grain` has what you need: each vertex's phase counts the waves across the lines, so it's the same all along one line. Its share is how much of each wave is on one side of its line, so leave gaps where that's near 0 or 1.

### Where two equations meet

$$ x = y = 2 $$

```ts run
const input = chain("x", "eq", "y", "eq", 2);
const sample = compileRegion(input, {}, ["x", "y"]);
sample({ x: [-3, 3], y: [-3, 3] }, 0.25).dots;
```

When two equations both have to be true, you get the points where their curves cross, in `dots`. If one part is an inequality, as in y = x < 3, you get the part of the curve where it's true.

### What ≠ leaves out

$$ \sin(xy) \neq 0 $$

```ts run
const input = ne(call(constants.sin, multiply("x", "y")), 0);
const sample = compileRegion(input, {}, ["x", "y"]);
const { sides } = sample({ x: [1, 2], y: [1, 2] }, 0.25);
sides.map((side) => side.included);
```

This is true everywhere except on a curve. The curve is given as a side that isn't included, to draw as a dashed line.

### An equation that fills an area

```ts run
const input = eq(abs("x"), "x");
const sample = compileRegion(input, {}, ["x", "y"]);
const { triangles } = sample({ x: [-2, 2], y: [-2, 2] }, 0.5);
triangles.length > 0;
```

|x| = x is true for every x that isn't negative, so its graph is a filled area and not a curve.

### Numbers that can't be solved for

$$ \cos x = x $$

```ts run
const equation = eq(call(constants.cos, "x"), "x");
const input = setBuilder("x", [["x", constants.reals]], [equation]);
compileSet(input, {})([-5, 5], 0.02).numbers.map(({ at }) => at);
```

The function that `compileSet` returns takes a range and the smallest distance you care about, such as the width of a pixel. It finds the separate numbers and the intervals in the set, by searching if they can't be solved for.

### Sampling a surface

$$ z = x + y $$

```ts run
const input = add("x", "y");
const sample = compileSurface(input, {}, ["x", "y"]);
const { positions, triangles } = sample({ x: [0, 1], y: [0, 1] }, 1);
[Array.from(positions), Array.from(triangles)];
```

The function that `compileSurface` returns takes a range for each variable and the space between points. Every three numbers in `positions` are a point's x, y and z, and every three in `triangles` are the points to join. Both are typed arrays, ready for a GPU, and are shown here as plain ones.

### A surface's normals

$$ z = x + y $$

```ts run
const input = add("x", "y");
const sample = compileSurface(input, {}, ["x", "y"]);
const { normals } = sample({ x: [0, 1], y: [0, 1] }, 1);
Array.from(normals.slice(0, 3));
```

A normal is an arrow of length 1 that points straight out from the surface, which 3D graphics use for lighting. Each point has one. A flat plane's are all the same, so only the first is shown.

### Where a surface stops

$$ z = \sqrt{1 - x^2 - y^2} $$

```ts run
const input = sqrt(subtract(1, add(power("x", 2), power("y", 2))));
const sample = compileSurface(input, {}, ["x", "y"]);
const { rims } = sample({ x: [-2, 2], y: [-2, 2] }, 1);
rims[0].map(({ at: [x, y], v }) => [x, y, v]);
```

The triangles are cut exactly where the surface ends. A rim is a line along that edge, for you to draw: here it's a rough circle, because the points are far apart.

### A surface that's only a point

$$z = \sqrt{-x^2 - y^2}$$

```ts run
const input = sqrt(subtract(negate(power("x", 2)), power("y", 2)));
const sample = compileSurface(input, {}, ["x", "y"]);
sample({ x: [-1, 1], y: [-1, 1] }, 0.5).points;
```

The only value is at the origin, so there are no triangles to draw. Separate points are listed in `points`, and separate lines in `lines`.

### Part of a surface

$$ z = x + y, \quad 0 \le y \le x \le 1 $$

```ts run
const input = add("x", "y");
const where = [le(0, "y"), le("y", "x"), le("x", 1)];
const sample = compileSurface(input, {}, ["x", "y"], { where });
const { positions, triangles } = sample({ x: [-2, 2], y: [-2, 2] }, 1);
[Array.from(positions), Array.from(triangles)];
```

Use `where` to draw the surface over only part of the plane. The triangles are cut exactly along that part's edges, which here make a triangle.

### A surface that breaks

$$ z = \frac{1}{x - y} $$

```ts run
const input = divide(1, subtract("x", "y"));
const sample = compileSurface(input, {}, ["x", "y"]);
sample({ x: [-1, 1], y: [-1, 1] }, 0.5, [-5, 5]).breaks;
```

The surface runs off to infinity along the line y = x. Triangles never cross a break like this one, and each side is cut off at the lowest and highest values you give, here −5 and 5.

### Cutting off at heights

$$ z = x^2 + y^2 $$

```ts run
const input = add(power("x", 2), power("y", 2));
const sample = compileSurface(input, {}, ["x", "y"]);
const { positions } = sample({ x: [-2, 2], y: [-2, 2] }, 0.5, [0, 2]);
Math.max(...positions.filter((_, i) => i % 3 === 2));
```

The last argument is the lowest and highest value to draw. The surface is cut off at exactly that height, so its highest points here are at 2.

### A finer grid in places

```ts run
const input = multiply.implicit("x", "y");
const sample = compileSurface(input, {}, ["x", "y"]);
const step = { x: [1, 2, 4], y: [] };
const { positions } = sample({ x: [0, 8], y: [0, 1] }, step);
Array.from(new Set(positions.filter((_, i) => i % 3 === 0)));
```

Instead of one spacing, you can list where the points should go along each variable. These are close together near 0 and farther apart after that. The ends of the range are always included.

### Waves too fast to sample

```ts run
const input = call(constants.sin, multiply(1000, "x", "y"));
const sample = compileSurface(input, {}, ["x", "y"]);
const { triangles, filled } = sample({ x: [4, 5], y: [4, 5] }, 0.25);
[triangles.length, filled!.triangles.length];
```

This surface goes up and down faster than the points can follow, so triangles through them would show a pattern that isn't there. `filled` is the space it moves through instead, here a slab from −1 to 1. Any part that can be drawn normally is still in `triangles`, but here there's none.

### Sampling a solid

$$ x + y + z < 1 $$

```ts run
const input = lt(add("x", "y", "z"), 1);
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const box = { x: [0, 2], y: [0, 2], z: [0, 2] };
const { positions, sides } = sample(box, 2);
Array.from(sides[0].triangles, (i) =>
  Array.from(positions.slice(3 * i, 3 * i + 3)),
);
```

The function that `compileSolid` returns takes a range for each variable and the space between points. A side is a surface where the solid ends. This one is a single triangle, shown by its corners.

### Where a solid is cut off

```ts run
const input = gt("z", multiply("x", "y"));
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const box = { x: [-1, 1], y: [-1, 1], z: [-1, 1] };
const { sides, ends } = sample(box, 0.5);
[sides.length, sides[0].triangles.length > 0, ends.length > 0];
```

This solid goes on forever, so the box you give cuts it off. `ends` covers the cuts, and together with `sides` it closes the solid with no gaps.

### An equation's surface

$$x^3 + y^3 + z^3 = 3xyz + z$$

```ts run
const input = eq(
  add(power("x", 3), power("y", 3), power("z", 3)),
  add(multiply.implicit(3, "x", "y", "z"), "z"),
);
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const { sides, ends } = sample({ x: [-2, 2], y: [-2, 2], z: [-2, 2] }, 0.5);
[sides.length, ends.length];
```

`compileSolid` draws equations too, without solving them for z. An equation has no inside to fill, so you get its surface as a single side.

### Lines and points in space

$$ x = y = z $$

```ts run
const input = chain("x", "eq", "y", "eq", "z");
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const { sides, lines } = sample({ x: [-1, 1], y: [-1, 1], z: [-1, 1] }, 0.5);
[sides.length, lines.length];
```

Two equations meet along a line, and three meet at a point. These are given in `lines` and `points`, as they are for a single equation that's only true along a line, such as |x| + |z| = 0.

### A surface left out of a solid

```ts run
const input = ne("z", "x");
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const { sheets } = sample({ x: [-1, 1], y: [-1, 1], z: [-1, 1] }, 0.5);
sheets.map((sheet) => sheet.included);
```

A sheet is a surface with no thickness. This one is a plane that's missing from a solid that fills the space around it, so it isn't `included`. For (x − z)² ≤ 0, a sheet that is included would be the whole solid.

### An equation's surface with waves too fast to sample

```ts run
const input = eq(
  call(constants.sin, multiply(1000, "x", "y", "z")),
  add("x", "y", "z"),
);
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const { filled } = sample({ x: [-2, 2], y: [-2, 2], z: [-2, 2] }, 0.25);
filled!.triangles.length > 0;
```

This surface goes back and forth faster than the points can follow, so you get the space it moves through, in `filled`. That's where x + y + z is between −1 and 1. Inequalities don't need this, since their sides show how far they reach.

### Whether a side is part of the solid

$$ 0 \le z < 1 $$

```ts run
const input = chain(0, "le", "z", "lt", 1);
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const box = { x: [-2, 2], y: [-2, 2], z: [-2, 2] };
sample(box, 0.5).sides.map((side) => side.included);
```

Each comparison in the chain gives one side, in the same order. The side at 0 is included because of the ≤, and the one at 1 isn't because of the <.

### A curve dense with points

```ts run
const input = power(-2, "x");
denseBranches(input).branches.map((branch) => branch.node);
```

$(-2)^x$ only has a value where x is a fraction with an odd denominator. Its graph is points packed closely along two curves, and never a solid line. This gives you both curves, to draw with `compileCurve`.

### A region dense with points

```ts run
const input = lt("y", power(-1, "x"));
const share = compileDenseShare(input, {}, ["x", "y"]);
[share(0.5, -2), share(0.5, 0), share(0.5, 2)];
```

Here only some of the points in an area solve the inequality, so you can shade it by how many do. That's ⅔ of them below −1, ⅓ between −1 and 1, and none above.

### A surface that's only dense

```ts run
const input = divide(power("x", "x"), "y");
const sample = compileDenseSurface(input, {}, ["x", "y"]);
const box = { x: [-2, 2], y: [-2, 2] };
sample(box, 0.25, [-2, 2]).map(({ numerator, exponents }) => ({
  numerator,
  from: Math.min(...exponents),
  to: Math.max(...exponents),
}));
```

For negative x, $z = x^x/y$ only has points where x is a fraction with an odd denominator, and there it has a whole curve. An even numerator puts the curve on one branch, and an odd one on the other. Each branch has a `surface`, with the exponent at each of its points so you can tell where to draw it.

### A solid dense with sheets

```ts run
const input = lt("y", power("x", "x"));
const sample = compileDenseSolid(input, {}, ["x", "y", "z"]);
const box = { x: [-2, 2], y: [-2, 2], z: [-2, 2] };
sample(box, 0.5).map(({ variable, exponent }) => ({ variable, exponent }));
```

For negative x, the solutions of $y < x^x$ are flat sheets, each at a single value of x. Each sheet's `surface` is ready to draw.
