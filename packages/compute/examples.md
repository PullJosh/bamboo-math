---
description: Examples of every compute function at work.
---

# Compute examples

What each compute function does to a struct. Each example shows the input and the result as math, where strands can write them, then the code and the JSON it returns. Every block of code is run when the docs are built, so the results are exactly what compute returns.

## Arithmetic

`simplifyArithmetic` evaluates numbers and drops trivial parts.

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

Every subexpression is simplified, so both sides of a relation are.

### Signs of terms

```ts run
const input = subtract(add("x", rational(-3)), negate("y"));
simplifyArithmetic(input);
```

Adding a negative becomes subtracting, and subtracting a negative becomes adding.

### Keeps how numbers were written

```ts run
const input = multiply.dot(decimal("0.5"), 3, grouped(add("y", 1), "square"));
simplifyArithmetic(input);
```

The product stays a decimal and the untouched bracketed sum keeps its node and style.

### Only inside at

```ts run
const input = eq(add("x", 0), add("y", 0));
simplifyArithmetic(input, { at: ["operands", 1] });
```

### Nothing to do

```ts run
const input = add(multiply.implicit(2, "x"), 1);
simplifyArithmetic(input);
```

The same node comes back.

## Combining like terms

`combineLikeTerms` combines terms whose variable parts match, and puts the terms in descending degree.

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

xy and yx are like terms: variables are compared, not written order.

### Opaque parts

```ts run
const input = add(
  multiply.implicit(3, call.bare(constants.sin, "x")),
  multiply.implicit(2, call.bare(constants.sin, "x")),
);
combineLikeTerms(input);
```

sin x isn't a polynomial, so it is treated as one atom, and 3 sin x and 2 sin x still combine.

### Terms that cancel

```ts run
const input = subtract(
  add(multiply.implicit(3, "x"), 5),
  multiply.implicit(3, "x"),
);
combineLikeTerms(input);
```

Terms that cancel are dropped.

### Nothing to do

```ts run
const input = add("x", "y", 1);
combineLikeTerms(input);
```

## Expanding

`expand` multiplies out products and powers of sums, then combines like terms. The whole polynomial expression around a product of sums is multiplied out together.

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

combine: false keeps every partial product, in the order multiplying out gives them.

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

The inner product expands first, then the outer one.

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

## Collecting

`collect` groups terms by powers of the variable it is given. Every other symbol is part of a coefficient.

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

Collecting by x instead would leave this unchanged.

## Solving

`solveFor` solves an equation for a variable when it is linear or quadratic in it, or has only one power of it, or of it plus something, treating every other symbol as a number. It returns the solved equation, variable = …, each value with no ±, and a problem when it can't solve.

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

An odd power has one real root, so there's no ±.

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

### A problem

```ts run
const input = eq(add(power("y", 3), "y"), "x");
solveFor(input, "y").problem;
```

Solving for x instead works: x = y³ + y.

## Solution sets

`solveSet` solves an equation for every value of a variable, as a set: a finite set for what `solveFor` solves, and set-builders over the integers for the endless solutions of sin, cos and tan. It reduces |u| = 0, √u = 0, uⁿ = 0 and a product equal to 0 first. `elementsBetween` lists a set's elements in a range, in order and each once.

### A finite set

```ts run
const input = eq(power("x", 2), 4);
solveSet(input, "x").set;
```

What `solveFor` solves, as a set.

### Endless solutions

```ts run
const input = eq(call(constants.cos, "x"), 0);
solveSet(input, "x").set;
```

A set-builder over the integers, the existing set-builder struct with k bound to ℤ.

### Two families

```ts run
const input = eq(call(constants.sin, "x"), fraction(1, 2));
solveSet(input, "x").set;
```

sin u = c has two families of solutions, joined with a union. arcsin ½ isn't worked out to π/6 yet.

### Inside a function

```ts run
const input = eq(call(constants.cos, multiply.implicit(2, "x")), 0);
solveSet(input, "x").set;
```

What's inside is solved with `solveFor`, with k as one more parameter.

### A product equal to 0

```ts run
const input = eq(multiply.implicit("x", call(constants.sin, "x")), 0);
solveSet(input, "x").set;
```

Each factor with x in it, equal to 0. |u| = 0, √u = 0 and uⁿ = 0 become u = 0 the same way.

### A problem

```ts run
const input = eq(call(constants.sin, add(power("x", 3), "x")), 0);
solveSet(input, "x").problem;
```

x³ + x = kπ is past what `solveFor` solves.

### Elements in a range

```ts run
const input = eq(call(constants.cos, "x"), 0);
const { set } = solveSet(input, "x");
elementsBetween(set, {}, -5, 5).map((e) => e.exact);
```

Each element exactly, with an integer put in for k. Each also has its value as a float, at.

### Values from the scope

```ts run
const input = eq(call(constants.sin, subtract("x", "a")), 0);
const { set } = solveSet(input, "x");
elementsBetween(set, { a: 1 }, 0, 7).map((e) => e.at);
```

Elements are valued with a scope, here a = 1.

### Can't be listed

```ts run
const input = eq(call(constants.sin, power("x", 2)), 0);
const { set } = solveSet(input, "x");
elementsBetween(set, {}, -4, 4);
```

x = ±√(kπ) isn't evenly spaced in k, so there's no way to tell which k are in range. Nothing comes back, as it also does for more than 4096 elements.

## Greatest common factor

`factor` takes out the greatest common factor first, numeric and variable. A negative leading coefficient gives a negative GCF, and rational coefficients a rational one, unless turned off with `negativeGcf` or `rationalGcf`.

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

The GCF is the gcd of the numerators over the lcm of the denominators.

### Rational GCF turned off

```ts run
const input = add(multiply.implicit(fraction(1, 2), "x"), fraction(1, 3));
factor(input, { rationalGcf: false });
```

## Squares

`factor` recognizes differences of squares and perfect-square trinomials. A polynomial that fits no pattern comes back as the same node.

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

## Trinomials

`factor` factors a trinomial ax² + bx + c over the integers, for any leading coefficient a: two numbers that multiply to ac and add to b give both factors.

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

## Cubes and grouping

`factor` recognizes sums and differences of cubes, and factors four-term polynomials by grouping the first two terms and the last two.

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

## Factoring completely

`factor` applies its methods in textbook order (GCF, then special patterns and trinomials, then grouping) to every polynomial in a node, and repeats on each new factor.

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

### Prime

```ts run
const input = add(power("x", 2), 1);
factor(input);
```

Nothing factors over the integers, so the same node comes back.

## Cancelling

`cancel` divides out the common factors of each fraction: both sides are factored completely, as `factor` does, and factors on both sides cancel, as do common numbers. A factor cancels with its opposite too, leaving −1. What remains is left factored.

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

The minus sign goes on the numerator.

### Numbers

```ts run
const input = divide(
  multiply.implicit(6, "x"),
  multiply.implicit(4, power("x", 2)),
);
cancel(input);
```

Common numbers cancel to lowest terms.

### A sum of cubes

```ts run
const input = divide(
  add(power("x", 3), 1),
  add(subtract(power("x", 2), "x"), 1),
);
cancel(input);
```

x³ + 1 is (x + 1)(x² − x + 1).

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

Anything `factor` treats as an atom, such as sin x, cancels like a symbol.

### Nothing in common

```ts run
const input = divide(add("x", 1), add("x", 2));
cancel(input);
```

### Inside an expression

```ts run
const input = add(1, divide(power("x", 2), "x"));
cancel(input);
```

Every fraction is cancelled, innermost first. Pass at to cancel only one.

### Cancelling widens the domain

```ts run
const input = divide(power("x", 2), "x");
[cancel(input), ...restrictions(input, {}, "x")];
```

x²/x has no value at 0, but x does. restrictions on the original says what it excluded.

## Differentiating

`differentiate` takes the derivative of an expression with respect to a variable, by the sum, product, quotient, power and chain rules and each known function's derivative. Every other symbol is a constant unless it's dependent; in an equation, every other symbol is dependent unless you say which are. The result has its arithmetic done, like terms combined and a quotient's numerator multiplied out, but isn't factored or cancelled. Given no variable, it carries out the derivatives written in a tree; `compileFloat`, `evaluateExact` and `evaluationProblems` do the same.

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

3(x² + 1)² times the derivative of the inside, 2x, with the numbers multiplied in front.

### The product rule

```ts run
const input = multiply.implicit(power("x", 2), call.bare(constants.sin, "x"));
differentiate(input, "x");
```

Each factor is differentiated in its place.

### The quotient rule

```ts run
const input = divide(add(power("x", 2), 1), subtract("x", 1));
differentiate(input, "x");
```

The numerator is multiplied out and its like terms combined.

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

A variable base and exponent: x^x = e^(x ln x).

### Numbers reduced

```ts run
const input = sqrt(add(power("x", 2), 1));
differentiate(input, "x");
```

2x/(2√(x² + 1)) with its 2s cancelled.

### A defined function

```ts run
const input = call(symbol("f"), multiply.implicit(3, "x"));
differentiate(input, "x", { scope: { f: lambda(["t"], power("t", 2)) } });
```

f(3x) = 9x², so 18x.

### A function with no definition

```ts run
const input = call(symbol("f"), power("x", 2));
differentiate(input, "x");
```

The chain rule with f′, a function derivative.

### Other symbols are constants

```ts run
const input = multiply.implicit("a", power("x", 2));
differentiate(input, "x");
```

### Implicit differentiation

```ts run
const input = eq(add(power("x", 2), power("y", 2)), 25);
differentiate(input, "x");
```

Both sides of an equation are differentiated, and every symbol in it besides x depends on x, so y has derivative dy/dx.

### A parameter in an equation

```ts run
const input = eq("y", multiply.implicit("a", "x"));
differentiate(input, "x", { dependent: ["y"] });
```

Naming the dependent symbols keeps the rest constant: without `dependent`, a would depend on x too.

### Carrying out a derivative

```ts run
const input = derivative(power("x", 3), "x", "x");
differentiate(input);
```

With no variable, the derivatives written in the tree are carried out: here, the second.

### A function's derivative

```ts run
const input = call(functionDerivative(symbol("f")), 2);
differentiate(input, { scope: { f: lambda(["t"], power("t", 3)) } });
```

f′(2) with f(t) = t³ is 3 · 2².

### dy/dx stays as written

```ts run
const input = derivative("y", "x");
differentiate(input);
```

The derivative of a lone symbol names a quantity, so it's left as it is.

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

Each term is differentiated in its place. The first term here is a constant, so the sum starts one later.

### Evaluating a derivative

```ts run
const input = derivative(power("x", 3), "x");
const slope = compileFloat(input, {}, "x");
[1, 2, 3].map(slope);
```

`compileFloat` carries out a derivative before compiling it.

### Restrictions see through it

```ts run
const input = derivative(call.bare(constants.ln, "x"), "x");
restrictions(input, {}, "x");
```

ln x needs x > 0, and its derivative, 1/x, needs x ≠ 0.

### No derivative

```ts run throws
const input = factorial("x");
differentiate(input, "x");
```

A factorial has no derivative by these rules, nor does a limit yet: differentiate throws.

## Limits

`findLimit` finds the limit of an expression as a variable approaches a point, from both sides or one, by the algebra of limits: each part's limit, combined, cancelling and then L'Hôpital's rule where that meets 0/0 or ∞/∞. Values are exact where they can be; what the rules can't decide is estimated from nearby values and comes back approximate. When there's no limit, a problem says why. It also finds a written limit, and `compileFloat`, `evaluateExact` and `evaluationProblems` use it.

### By putting the point in

```ts run
const input = power("x", 2);
findLimit(input, "x", 3).value;
```

### A hole, by cancelling

```ts run
const input = divide(subtract(power("x", 2), 1), subtract("x", 1));
findLimit(input, "x", 1).value;
```

### sin x / x

```ts run
const input = divide(call.bare(constants.sin, "x"), "x");
findLimit(input, "x", 0).value;
```

0/0, so L'Hôpital's rule: cos x / 1, which is exactly 1 at 0.

### L'Hôpital twice

```ts run
const input = divide(subtract(1, call.bare(constants.cos, "x")), power("x", 2));
findLimit(input, "x", 0).value;
```

### 0 · ∞

```ts run
const input = multiply.implicit("x", call.bare(constants.ln, "x"));
findLimit(input, "x", 0, { side: "right" }).value;
```

Rewritten as ln x / (1/x), which is ∞/∞.

### 1^∞

```ts run
const input = power(add(1, divide(1, "x")), "x");
findLimit(input, "x", constants.infinity).value;
```

As e^(x ln(1 + 1/x)), whose exponent goes to 1.

### A rational function at ∞

```ts run
const input = divide(
  add(multiply.implicit(3, power("x", 2)), 1),
  subtract(multiply.implicit(2, power("x", 2)), "x"),
);
findLimit(input, "x", constants.infinity).value;
```

The bottom is ∞ − ∞, settled by taking 2x² out.

### Growth rates

```ts run
const input = divide(power(constants.e, "x"), power("x", 2));
findLimit(input, "x", constants.infinity).value;
```

### An exact value

```ts run
const input = call.bare(constants.arctan, "x");
findLimit(input, "x", constants.infinity).value;
```

### Bounded over growing

```ts run
const input = divide(call.bare(constants.sin, "x"), "x");
findLimit(input, "x", constants.infinity).value;
```

sin x has no limit at ∞, but it stays between −1 and 1, so over x it goes to 0.

### From one side

```ts run
const input = divide(1, "x");
[
  findLimit(input, "x", 0, { side: "left" }).value,
  findLimit(input, "x", 0, { side: "right" }).value,
];
```

### Sides that differ

```ts run
const input = divide(abs("x"), "x");
findLimit(input, "x", 0).problem;
```

Each side's limit comes with the problem.

### No value on one side

```ts run
const input = sqrt("x");
findLimit(input, "x", 0).problem;
```

√x has no value left of 0. From the right, its limit is 0.

### Oscillating

```ts run
const input = call(constants.sin, divide(1, "x"));
findLimit(input, "x", 0).problem;
```

### Estimated

```ts run
const input = subtract(sqrt(add(power("x", 2), "x")), "x");
findLimit(input, "x", constants.infinity).value;
```

∞ − ∞ the rules can't settle here, so it's estimated from values for large x, and comes back as an approximate number.

### A written limit

```ts run
const input = limit(divide(call.bare(constants.sin, "x"), "x"), "x", 0);
findLimit(input).value;
```

### Evaluating a written limit

```ts run
const input = limit(power("t", 2), "t", "x");
const f = compileFloat(input, {}, "x");
[1, 2, 3].map(f);
```

lim_{t→x} t² is x², so `compileFloat` gives x² at each x.

### A limit with no value

```ts run
const input = limit(divide(1, "t"), "t", 0);
evaluationProblems(input);
```

## Integrals

`integrate` integrates an expression with respect to a variable. Without bounds it finds an antiderivative by the methods of a calculus course: a table of integrals, substitution, integration by parts, partial fractions and powers of trig functions. Each antiderivative is checked by differentiating it, so it may find none but never a wrong one, and it comes back with a constant of integration. With from and to it gives a definite integral, taking limits at infinite bounds and at breaks between them, and estimates one with no antiderivative to be found. When there's no value, a problem says why. It also integrates a written integral, and `compileFloat`, `evaluateExact` and `evaluationProblems` use it.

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

C is an ordinary symbol, returned beside the value so an app can find it.

### A fresh constant

```ts run
const input = multiply.implicit("C", "x");
const { value, constant } = integrate(input, "x");
[value, constant];
```

C is taken by the integrand, so the constant is C₁.

### Without a constant

```ts run
const input = power("x", 2);
integrate(input, "x", { constant: false }).value;
```

### 1/x

```ts run
const input = divide(1, "x");
integrate(input, "x", { constant: false }).value;
```

ln|x|, which has 1/x as its derivative on both sides of 0.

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

With u = x², x dx is du/2.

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

Integrating by parts twice gives the integral again, so it's solved for.

### Partial fractions

```ts run
const input = divide(add("x", 1), subtract(add(power("x", 2), "x"), 2));
integrate(input, "x", { constant: false }).value;
```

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

e^(x²) has no antiderivative written with the usual functions.

### A piecewise function

```ts run
const input = piecewise([[1, gt("x", 0)]], 0);
integrate(input, "x", { from: -1, to: 1 }).value;
```

Each case is integrated where it holds. Without bounds, a piecewise function gives no antiderivative.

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

### Symbols for bounds

```ts run
const input = symbol("x");
integrate(input, "x", { from: "a", to: "b" }).value;
```

### To ∞

```ts run
const input = divide(1, power("x", 2));
integrate(input, "x", { from: 1, to: constants.infinity }).value;
```

An improper integral, as the limit of F at ∞.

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

1/x² runs off to ∞ at 0, between the bounds.

### No values

```ts run
const input = sqrt("x");
integrate(input, "x", { from: -2, to: -1 }).problem;
```

### Estimated

```ts run
const input = power(constants.e, power("x", 2));
integrate(input, "x", { from: 0, to: 1 }).value;
```

With no antiderivative to be found, it's estimated numerically, and comes back as an approximate number.

### A written integral

```ts run
const input = integral(power("x", 2), "x", 0, 3);
integrate(input).value;
```

### Integrals inside

```ts run
const input = integral(integral(multiply.implicit("x", "y"), "x"), "y");
integrate(input).value;
```

The inner integral is integrated first, without a constant of its own; the outer one adds C.

### Evaluating a written integral

```ts run
const input = integral(power("t", 2), "t", 0, "x");
const f = compileFloat(input, {}, "x");
[1, 2, 3].map(f);
```

∫₀ˣ t² dt is x³/3.

### An indefinite integral has no value

```ts run
const input = integral(power("x", 2), "x");
evaluationProblems(input);
```

## Evaluating

`evaluateExact` gives an expression's value as a struct, with the values of its symbols in a scope: exactly when it can, as a rational or a sum of rational multiples of π and square roots written one way however it was written (√8 is 2√2, ½π is π/2), and as an approximate number when not. `evaluateFloat` gives it as a JavaScript number. `compileFloat` turns an expression into a fast function of one variable, for evaluating at many points. `evaluationProblems` says why an expression has no value from a scope, so an app checks once and then evaluates as often as it needs.

### Exactly

```ts run
const input = add(fraction(1, 3), fraction(2, 3), divide("x", 4));
evaluateExact(input, { x: 2 });
```

Exact rational arithmetic on bigints: 1/3 + 2/3 is exactly 1.

### Beyond floating point

```ts run
const input = add(power(10, 20), 1);
evaluateExact(input);
```

A float can't hold 10²⁰ + 1; an exact rational can.

### Exact roots

```ts run
const input = add(sqrt(fraction(4, 9)), power(-8, fraction(1, 3)));
evaluateExact(input);
```

Roots and rational powers are exact when the answer is rational, and odd roots of negatives are real.

### Numbers in the scope

```ts run
const input = multiply("x", 3);
evaluateExact(input, { x: 0.1 });
```

A number in the scope is read as it's written, so 0.1 is 1/10, not the float nearest it.

### π and square roots

```ts run
const input = add(
  multiply(sqrt(2), sqrt(8)),
  call(constants.sin, divide(constants.pi, 4)),
  multiply(fraction(-1, 2), constants.pi),
);
evaluateExact(input);
```

Rational multiples of π and square roots are exact too, written one way: √2·√8 is 4, sin(π/4) is √2/2, and −½π is −π/2.

### Inexact values

```ts run
const input = add(1, root(2, 3));
evaluateExact(input);
```

Any other value (a cube root, e, sin 1), or one too large to work out exactly, comes back as an approximate number, with at most 15 significant digits: a double holds 15 to 17, and rounding can spoil the last.

### No real value

```ts run
const input = divide(1, subtract(2, 2));
evaluateExact(input);
```

Nothing comes back when there's no real value.

### In floating point

```ts run
const input = add(1, sqrt(2));
evaluateFloat(input);
```

A JavaScript number, for code that computes with the value rather than shows it.

### Constants and functions

```ts run
const input = call(constants.sin, divide(constants.pi, 6));
evaluateFloat(input);
```

Angles are in radians.

### Infinity

```ts run
const input = divide(-1, 0);
evaluateFloat(input);
```

Floating point throughout: 1/0 is ±Infinity, as in JavaScript, and NaN where there's no real value.

### Definitions in the scope

```ts run
const input = call(symbol("f"), "a");
evaluateFloat(input, {
  a: add("b", 1),
  b: 2,
  f: lambda(["x"], power("x", 2)),
});
```

A scope value can be a node: an expression for a symbol, or a lambda for a function.

### At many points

```ts run
const input = divide(1, "x");
const f = compileFloat(input, {}, "x");
[-2, -1, 0, 1, 2].map(f);
```

`compileFloat` compiles once, then evaluates in plain numbers with no struct per point, so a graph can call it hundreds of times a frame. 1/0 is Infinity, as in JavaScript.

### Several variables

```ts run
const input = subtract("x", "y");
const f = compileFloat(input, {}, ["x", "y"]);
[f(5, 2), f(2, 5)];
```

Given a list of variables, `compileFloat` compiles a function of all of them, taking their values in the same order.

### What's missing from the scope

```ts run
const input = add("a", call(symbol("f"), "x"));
evaluationProblems(input, {}, { variables: ["x"] });
```

variables names the symbols a compiled function will be given values for.

### Circular definitions and wrong arity

```ts run
const input = add("a", call(symbol("f"), 1, 2));
evaluationProblems(input, {
  a: add("b", 1),
  b: symbol("a"),
  f: lambda(["x"], "x"),
});
```

### Sums and products over an index

```ts run
const input = summation(divide(1, "n"), "n", 1, 4);
evaluateExact(input);
```

∑ and ∏ are worked out term by term, so the bounds must come to whole numbers, with at most 10,000 terms between them.

### A graph of a sum

```ts run
const input = summation(divide(power("x", "n"), factorial("n")), "n", 0, "k");
const f = compileFloat(input, { k: 10 }, "x");
[0, 1, 2].map(f);
```

The variable can be in a term or in a bound.

### A sum to infinity

```ts run
const input = summation(divide(1, power(2, "n")), "n", 0, constants.infinity);
evaluateExact(input);
```

A geometric sum to ∞ is its first term divided by 1 minus the ratio.

### A sum to infinity that diverges

```ts run
const input = summation(power(2, "n"), "n", 0, constants.infinity);
evaluationProblems(input);
```

A geometric sum diverges unless its ratio is between −1 and 1.

### A sum to infinity that isn't geometric

```ts run
const input = summation(divide(1, power("n", 2)), "n", 1, constants.infinity);
evaluationProblems(input);
```

Any other sum to ∞ has no value yet, even one that converges, as this one does. It's never estimated.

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

The first case that holds gives the value, and `otherwise` gives it where none does.

### A piecewise function with an undefined condition

```ts run
const input = piecewise([
  [1, gt(divide(1, "x"), 0)],
  [2, eq("x", 0)],
]);
evaluateExact(input, { x: 0 });
```

A condition with an undefined side, as `1/x > 0` has at `0`, doesn't hold, so the next case is tried.

### A piecewise function with no case that holds

```ts run
const f = compileFloat(piecewise([[power("x", 2), gt("x", 0)]]));
[2, -2].map(f);
```

Without an `otherwise`, there's no value where no case holds.

### Not a number

```ts run
const input = eq("x", 1);
evaluationProblems(input, { x: 1 });
```

An equation, a set, i, or ± has no single real value.

### Why there's no exact value

```ts run
const input = add(1, sqrt(2));
evaluationProblems(input, {}, { exact: true });
```

With exact, one more problem says where an exact value fails, and why: inexact, `noValue` or `tooLarge`.

### Naming subscripted symbols

```ts run
const input = symbol("x", 1);
symbolKey(input);
```

A scope is keyed by name, and `symbolKey` gives the key for any symbol.

## Testing relations

`holds` says whether an equation or inequality is true, with the values of its symbols in a scope: true, false, or undefined when it can't be told. `compileHolds` does the same at many points.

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

≥ holds where the sides are equal, and > doesn't.

### Exactly

```ts run
const input = eq(add(decimal("0.1"), decimal("0.2")), decimal("0.3"));
holds(input);
```

Sides with exact values are compared exactly, so this holds, though 0.1 + 0.2 !== 0.3 in JavaScript.

### Irrational sides

```ts run
const input = eq(power(sqrt(2), 2), 2);
holds(input);
```

Otherwise the sides are compared in floating point, where values within about 12 significant digits count as equal. (√2)² is 2.0000000000000004 as a float.

### A chain

```ts run
const input = chain(1, "lt", "x", "le", 3);
[0, 1, 2, 3, 4].map((x) => holds(input, { x }));
```

A chain holds when every link does.

### A system

```ts run
const input = system(gt("x", 0), lt("y", "x"));
holds(input, { x: 2, y: 1 });
```

A system holds when every relation in it does.

### Definitions in the scope

```ts run
const input = lt(call(symbol("f"), "a"), 10);
holds(input, {
  a: add("b", 1),
  b: 2,
  f: lambda(["x"], power("x", 2)),
});
```

### Can't be told

```ts run
const input = gt(divide(1, "x"), 0);
holds(input, { x: 0 });
```

undefined when a side has no real value, as here, or a symbol isn't in the scope. `evaluationProblems` on each side says why.

### At many points

```ts run
const input = gt(multiply.implicit("x", "y"), 1);
const inside = compileHolds(input, {}, ["x", "y"]);
[inside(2, 1), inside(-2, -1), inside(-2, 1), inside(0, 5)];
```

`compileHolds` compiles a relation into a fast test of its variables, as a graph shading a region needs. It compares in floating point only, and a side that isn't finite, such as 1/0, has no value.

## Domains

`restrictions` lists the conditions an expression puts on a variable to have a real value, read from the expression as written. `domain` solves them together into the one set where the expression has a value. `specialPoints` solves their boundaries and sorts each point in a range into a hole, pole, jump, edge or isolated point by the values beside it. [Graphing](/reference/compute/examples/graphing) shows curves and surfaces cut exactly at those points.

### Restrictions

```ts run
const input = divide(sqrt("x"), subtract("x", 2));
restrictions(input, {}, "x");
```

A denominator isn't 0, and a square root's radicand isn't negative. Logarithms, inverse sines, tan and negative or fractional powers have theirs too.

### As written

```ts run
const input = divide(power("x", 2), "x");
restrictions(input, {}, "x");
```

x²/x simplifies to x, but as written it has no value at 0.

### Through definitions

```ts run
const input = call(symbol("f"), multiply.implicit(2, "x"));
restrictions(input, { f: lambda(["t"], divide(1, "t")) }, "x");
```

A function's restrictions, with its argument put in.

### Trigonometric

```ts run
const input = call(constants.tan, "x");
restrictions(input, {}, "x");
```

### The domain

```ts run
const input = sqrt(divide(3, "x"));
domain(input, {}, "x");
```

The restrictions are x ≠ 0 and 3/x ≥ 0. Where both hold is (0, ∞), given as `set`.

### A domain in pieces

```ts run
const input = divide(1, sqrt(subtract(power("x", 2), 4)));
domain(input, {}, "x");
```

Intervals and lone points, in increasing order, as `solveSet` gives an inequality's solutions.

### A domain that can't be listed

```ts run
const input = call(constants.tan, "x");
domain(input, {}, "x");
```

tan x has no value at π/2 + kπ, endlessly many points, so there's no `set`, and `problem` says why.

### A domain with a parameter

```ts run
const input = divide(1, subtract("x", "a"));
domain(input, { a: 2 }, "x");
```

A number the scope gives a symbol is put in before solving, so x − a ≠ 0 is x ≠ 2.

### A parameter without a value

```ts run
const input = divide(1, subtract("x", "a"));
domain(input, {}, "x");
```

Without a number for a, where x − a ≠ 0 holds depends on a, so the domain is an `otherSymbols` problem.

### A hole

```ts run
const input = divide(subtract(power("x", 2), 1), subtract("x", 1));
specialPoints(input, {}, "x", -10, 10).points;
```

No value at 1, but the same limit, 2, from each side. left and right are the limits from below and above.

### Poles

```ts run
const input = divide(1, "x");
specialPoints(input, {}, "x", -10, 10).points;
```

A limit of ±Infinity is a pole, with the way it runs off on each side. A logarithm's slow growth counts too.

### Edges

```ts run
const input = sqrt(subtract(power("x", 2), 4));
specialPoints(input, {}, "x", -10, 10).points;
```

A value on one side only. These edges are closed, with a value at the point: an undefined limit means no value on that side.

### A jump

```ts run
const input = divide(abs("x"), "x");
specialPoints(input, {}, "x", -10, 10).points;
```

### Endlessly many

```ts run
const input = call(constants.tan, "x");
specialPoints(input, {}, "x", -5, 5).points.map((p) => p.exact);
```

Boundaries are solved with `solveSet`, so tan x has a pole at every π/2 + kπ in the range. Each point's exact place is given beside its float.

### Unsolved

```ts run
const input = call(constants.tan, power("x", 3));
specialPoints(input, {}, "x", -5, 5).unsolved;
```

A restriction whose boundary can't be solved, or has too many solutions in the range, comes back unsolved. `compileCurve` searches for its points instead.

## Graphing

`compileCurve` prepares a curve for a graph, `compileSurface` a surface over two variables, `compileRegion` the region where an inequality in two variables holds or the curve of an equation in them, `compileSolid` the solid where an inequality in three holds or the surface of an equation in them, and `compileSet` the parts of a number line in a set. Each does its solving once and returns a function that samples any range, giving unbroken pieces that are ready to draw. `compileKeyPoints` finds the points on a curve worth marking, and `compileEquationKeyPoints` those on an equation's curve. `denseBranches`, `compileDenseShare`, `compileDenseSurface` and `compileDenseSolid` are for graphs that are only dense with points, such as $(-2)^x$.

### Sampling a curve

```ts run
const input = power("x", 2);
const sample = compileCurve(input, {}, "x");
sample({ x: [-2, 2] }, 1).pieces;
```

`compileCurve` returns a function that takes a range and a step. A curve with no breaks is one piece, to draw as one line: t is the variable's value and v is the curve's.

### Sampling again

```ts run
const input = power("x", 2);
const sample = compileCurve(input, {}, "x");
[sample({ x: [0, 1] }, 0.5), sample({ x: [10, 11] }, 0.5)].map(
  ({ pieces }) => pieces[0],
);
```

Compile once and sample as often as the view changes, as when a graph is panned or zoomed.

### Too many waves to sample

```ts run
const input = call(constants.cos, power(2, "x"));
const sample = compileCurve(input, {}, "x");
const { bands } = sample({ x: [0, 20] }, 0.02);
bands.map((band) => [band[0], band.at(-1)]);
```

Where a curve goes back and forth more often than it's sampled, joining the samples would draw a pattern that's only from where they land. It's given as a band instead: the lowest and highest the curve goes at each place, to be filled between. The pieces cover the rest.

### Where a curve stops

```ts run
const input = sqrt("x");
const sample = compileCurve(input, {}, "x");
const { pieces } = sample({ x: [-1, 1] }, 0.25);
pieces.map((piece) => piece.map(({ t, v }) => [t, v]));
```

Each piece of a curve starts and ends exactly at a special point, so √x starts at (0, 0) however it's sampled.

### Running off to infinity

```ts run
const input = divide(1, "x");
const sample = compileCurve(input, {}, "x");
const { pieces, asymptotes } = sample({ x: [-1, 1] }, 0.25);
const [left, right] = pieces;
const ends = [left.at(-1), right[0]].map(({ t, v }) => [t, v]);
[ends, asymptotes];
```

A piece next to a pole ends at ±Infinity, the way it runs off, and the pole is an asymptote.

### Holes and dots

```ts run
const input = divide(call(constants.sin, "x"), call(constants.sin, "x"));
const sample = compileCurve(input, {}, "x");
const { holes } = sample({ x: [-4, 4] }, 0.1);
holes.map(({ t, v }) => [t, v]);
```

Holes are drawn as open circles. Edges and lone points come back as dots, drawn filled.

### Searching

```ts run
const input = call(constants.tan, power("x", 3));
const sample = compileCurve(input, {}, "x");
const { pieces } = sample({ x: [1, 1.3] }, 0.01);
pieces.map((piece) => piece.at(-1));
```

An unsolved pole is found between samples, by bisection where they change sign and a search for a peak where they don't. The first piece ends at this one, at the cube root of π/2. Its place is only estimated, so it isn't listed as an asymptote. Holes, and poles that grow as slowly as a logarithm, can't be found this way.

### Key points

```ts run
const input = subtract(subtract(power("x", 2), multiply.implicit(2, "x")), 3);
const keyPoints = compileKeyPoints(input, {}, "x");
keyPoints({ x: [-5, 5] }, 0.1).map(({ kinds, t, v }) => ({ kinds, t, v }));
```

The points a graph marks for clicking: where the curve crosses an axis, and where it turns. Each has its exact place too, as exactT and exactV, when it has one.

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

`compileEquationKeyPoints` finds them for a curve that isn't solved for either variable. This one crosses both axes at the origin, and its loop has a highest point and a rightmost one.

### Sampling a region

$$ x < y \le 1 $$

```ts run
const input = chain("x", "lt", "y", "le", 1);
const sample = compileRegion(input, {}, ["x", "y"]);
const { triangles, sides } = sample({ x: [-2, 2], y: [-2, 2] }, 0.5);
[triangles.length > 0, sides.map((side) => side.included)];
```

`compileRegion` returns a function that takes a range for each variable and a step. The triangles fill the region. Each side is a line to draw along its boundary, and says whether it's part of the region: the one at y = 1 is, and the one along y = x isn't.

### A region that can't be solved

$$ \sin(xy) > 0 $$

```ts run
const input = gt(call(constants.sin, multiply("x", "y")), 0);
const sample = compileRegion(input, {}, ["x", "y"]);
const { sides } = sample({ x: [1, 2], y: [1, 2] }, 0.25);
const [x, y] = sides[0].line[0];
(x * y).toFixed(5);
```

No variable can be solved for here, so the boundary is found between samples, where the inequality starts to fail. Every place on this side is where xy = π. Anything narrower than the step can be missed.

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

`compileRegion` takes an equation too. Its graph is only the region's sides, found where the equation's two sides are equal, with nothing solved for.

### Lines too close together

```ts run
const input = eq(
  call(constants.sin, add(power("x", 2), power("y", 2))),
  call(constants.cos, multiply("x", "y")),
);
const sample = compileRegion(input, {}, ["x", "y"]);
sample({ x: [100, 101], y: [100, 101] }, 0.25).areas;
```

Where an equation's lines are closer together than it's sampled, tracing them would draw a pattern that's only from where the samples land. These places are given as areas instead, each by two of its corners, to be filled. The sides are the lines everywhere else.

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

This wave goes back and forth across the line y = −x, so its lines are diagonal. The grain says so, for drawing them as waves 0.2 long in place of the real ones, which are too short to see. A vertex's phase is how many waves it is across the lines, so it's the same all along one. Its share is how much of each wave is on one side of its line, so there are gaps to leave where it's near 0 or 1.

### Where two equations meet

$$ x = y = 2 $$

```ts run
const input = chain("x", "eq", "y", "eq", 2);
const sample = compileRegion(input, {}, ["x", "y"]);
sample({ x: [-3, 3], y: [-3, 3] }, 0.25).dots;
```

Two equations that both have to hold give the points where their curves meet. One with an inequality, as in y = x < 3, gives its curve only where the inequality holds.

### What ≠ leaves out

$$ \sin(xy) \neq 0 $$

```ts run
const input = ne(call(constants.sin, multiply("x", "y")), 0);
const sample = compileRegion(input, {}, ["x", "y"]);
const { sides } = sample({ x: [1, 2], y: [1, 2] }, 0.25);
sides.map((side) => side.included);
```

This holds everywhere but on a curve, which is given as a side that isn't included.

### An equation that fills an area

```ts run
const input = eq(abs("x"), "x");
const sample = compileRegion(input, {}, ["x", "y"]);
const { triangles } = sample({ x: [-2, 2], y: [-2, 2] }, 0.5);
triangles.length > 0;
```

|x| = x holds for every x that isn't negative, so its graph has area.

### Numbers that can't be solved for

$$ \cos x = x $$

```ts run
const equation = eq(call(constants.cos, "x"), "x");
const input = setBuilder("x", [["x", constants.reals]], [equation]);
compileSet(input, {})([-5, 5], 0.02).numbers.map(({ at }) => at);
```

`compileSet` returns a function that takes a range and the smallest distance that matters, such as a pixel. It lists the set's separate numbers and its intervals, found between samples where they can't be solved for.

### Sampling a surface

$$ z = x + y $$

```ts run
const input = add("x", "y");
const sample = compileSurface(input, {}, ["x", "y"]);
const { positions, triangles } = sample({ x: [0, 1], y: [0, 1] }, 1);
[Array.from(positions), Array.from(triangles)];
```

`compileSurface` returns a function that takes a range for each variable and a step. Every three positions are a vertex: x, y and the surface's value. Every three numbers in triangles are a triangle's vertices. Both are typed arrays, ready for a GPU, and written as plain ones here.

### A surface's normals

$$ z = x + y $$

```ts run
const input = add("x", "y");
const sample = compileSurface(input, {}, ["x", "y"]);
const { normals } = sample({ x: [0, 1], y: [0, 1] }, 1);
Array.from(normals.slice(0, 3));
```

Each vertex has a unit vector at right angles to the surface, for lighting it. This is the first one, and a plane's are all alike.

### Where a surface stops

$$ z = \sqrt{1 - x^2 - y^2} $$

```ts run
const input = sqrt(subtract(1, add(power("x", 2), power("y", 2))));
const sample = compileSurface(input, {}, ["x", "y"]);
const { rims } = sample({ x: [-2, 2], y: [-2, 2] }, 1);
rims[0].map(({ at: [x, y], v }) => [x, y, v]);
```

A surface's triangles are cut where it stops. A rim is a line it stops along: here a coarse circle, with every point on the real one.

### A surface that's only a point

$$z = \sqrt{-x^2 - y^2}$$

```ts run
const input = sqrt(subtract(negate(power("x", 2)), power("y", 2)));
const sample = compileSurface(input, {}, ["x", "y"]);
sample({ x: [-1, 1], y: [-1, 1] }, 0.5).points;
```

There's a value only at the origin, so there are no triangles. Points that stand apart from the rest of a surface are listed in points, and lines that do in lines.

### Part of a surface

$$ z = x + y, \quad 0 \le y \le x \le 1 $$

```ts run
const input = add("x", "y");
const where = [le(0, "y"), le("y", "x"), le("x", 1)];
const sample = compileSurface(input, {}, ["x", "y"], { where });
const { positions, triangles } = sample({ x: [-2, 2], y: [-2, 2] }, 1);
[Array.from(positions), Array.from(triangles)];
```

`where` gives conditions for the region to draw the surface over. Its triangles are cut exactly along the region's edges, here a triangle's.

### A surface that breaks

$$ z = \frac{1}{x - y} $$

```ts run
const input = divide(1, subtract("x", "y"));
const sample = compileSurface(input, {}, ["x", "y"]);
sample({ x: [-1, 1], y: [-1, 1] }, 0.5, [-5, 5]).breaks;
```

A break is a line the surface runs off to ±∞ or jumps along. No triangle joins its two sides, and each is cut off at the lowest and highest values given, here −5 and 5.

### Cutting off at heights

$$ z = x^2 + y^2 $$

```ts run
const input = add(power("x", 2), power("y", 2));
const sample = compileSurface(input, {}, ["x", "y"]);
const { positions } = sample({ x: [-2, 2], y: [-2, 2] }, 0.5, [0, 2]);
Math.max(...positions.filter((_, i) => i % 3 === 2));
```

The last argument is the lowest and highest value to include. The surface is cut off exactly there, not at the nearest sample, so this one's highest vertices are at 2.

### A finer grid in places

```ts run
const input = multiply.implicit("x", "y");
const sample = compileSurface(input, {}, ["x", "y"]);
const step = { x: [1, 2, 4], y: [] };
const { positions } = sample({ x: [0, 8], y: [0, 1] }, step);
Array.from(new Set(positions.filter((_, i) => i % 3 === 0)));
```

In place of one step, list the places to sample at along each variable. The ends of the range are always included. These are the values of x, close together near 0 and far apart away from it.

### Waves too fast to sample

```ts run
const input = call(constants.sin, multiply(1000, "x", "y"));
const sample = compileSurface(input, {}, ["x", "y"]);
const { triangles, filled } = sample({ x: [4, 5], y: [4, 5] }, 0.25);
[triangles.length, filled!.triangles.length];
```

Where a surface goes up and down too fast for the grid to follow, triangles through the samples would be a pattern that's only from where they land. The space it goes all through is given instead, as triangles that enclose it: here a slab, from the lowest it goes, −1, to the highest, 1. The surface's own triangles are the rest of it, and here there's none.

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

`compileSolid` returns a function that takes a range for each variable and a step. A side is where the solid itself ends. This one is a single triangle, given here as its corners.

### Where a solid is cut off

```ts run
const input = gt("z", multiply("x", "y"));
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const box = { x: [-1, 1], y: [-1, 1], z: [-1, 1] };
const { sides, ends } = sample(box, 0.5);
[sides.length, sides[0].triangles.length > 0, ends.length > 0];
```

This solid goes on forever, so the box cuts it off. The ends cover the cuts, and together with the sides they enclose it with no gaps, so it can be drawn filled.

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

`compileSolid` takes an equation too. It encloses nothing, so its surface is the one side, found where the equation's two sides are equal, with nothing solved for.

### Lines and points in space

$$ x = y = z $$

```ts run
const input = chain("x", "eq", "y", "eq", "z");
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const { sides, lines } = sample({ x: [-1, 1], y: [-1, 1], z: [-1, 1] }, 0.5);
[sides.length, lines.length];
```

Two equations meet along lines, and three at points. An equation that holds only on a line or at a point, as |x| + |z| = 0 does, gives those too.

### A surface left out of a solid

```ts run
const input = ne("z", "x");
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const { sheets } = sample({ x: [-1, 1], y: [-1, 1], z: [-1, 1] }, 0.5);
sheets.map((sheet) => sheet.included);
```

A sheet is a surface with nothing between its two sides. This plane is left out of a solid that's everywhere else. One that is included is all there is of a solid, as of (x − z)² ≤ 0.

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

An equation's surface can go back and forth too fast for the grid as well. This one goes all through the space where x + y + z is between −1 and 1, which is given as `filled`. An inequality's solid has no need of it: its sides are along the farthest it goes.

### Whether a side is part of the solid

$$ 0 \le z < 1 $$

```ts run
const input = chain(0, "le", "z", "lt", 1);
const sample = compileSolid(input, {}, ["x", "y", "z"]);
const box = { x: [-2, 2], y: [-2, 2], z: [-2, 2] };
sample(box, 0.5).sides.map((side) => side.included);
```

Each relation that bounds the solid has a side of its own, in order. The one at 0 is included, and the one at 1 isn't.

### A curve dense with points

```ts run
const input = power(-2, "x");
denseBranches(input).branches.map((branch) => branch.node);
```

$(-2)^x$ has a value only where x is a fraction with an odd denominator, so its graph is points arbitrarily close together on two curves, and no stretch of either. Give each to `compileCurve` to draw it.

### A region dense with points

```ts run
const input = lt("y", power(-1, "x"));
const share = compileDenseShare(input, {}, ["x", "y"]);
[share(0.5, -2), share(0.5, 0), share(0.5, 2)];
```

The share of the points nearby that solve the inequality, to shade a graph by: ⅔ below −1, ⅓ between −1 and 1, and none above.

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

Where $x < 0$, $z = x^x/y$ has points only where x is a fraction with an odd denominator, and at each such x it has a whole hyperbola: on one branch if the numerator is even, and on the other if it's odd. Each branch comes as a `surface`, with the exponent at each of its vertices, here x. Draw it where the exponent is such a fraction.

### A solid dense with sheets

```ts run
const input = lt("y", power("x", "x"));
const sample = compileDenseSolid(input, {}, ["x", "y", "z"]);
const box = { x: [-2, 2], y: [-2, 2], z: [-2, 2] };
sample(box, 0.5).map(({ variable, exponent }) => ({ variable, exponent }));
```

Where $x < 0$, the solutions of $y < x^x$ are whole half-planes, each at one x. Each sheet's `surface` is ready to draw.
