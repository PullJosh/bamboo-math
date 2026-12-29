---
description: Examples of every kind of struct, and of the functions that build, compare and walk them.
---

# Structs examples

What structs builds for each piece of math. Each example shows the math, then the code that builds it and the JSON it returns. Every block of code is run when the docs are built, so the JSON is exactly what structs builds.

## Numbers

Every exact number is a rational in lowest terms, stored as integer strings, as `integer` and `rational` build them. How it was written is kept in its style: `decimal`, `fraction`, `mixed`, `percent` and `scientific` build numbers written those ways. `approximate` builds a number known only to some significant digits.

### Integer

$$
42
$$

```ts run
integer(42);
```

### Negative integer

$$
-7
$$

```ts run
integer(-7);
```

The sign lives on the numerator. `negate(7)` builds this same number: a minus on a number folds into it.

### Integer beyond JavaScript's safe range

$$
123456789012345678901234567890
$$

```ts run
integer("123456789012345678901234567890");
```

Digits are strings, so any size survives JSON.

### Rational with no style

$$
\frac{3}{4}
$$

```ts run
rational(6, 8);
```

The 6/8 is not saved anywhere. `rational()` keeps only the reduced value, 3/4, and adds no style, so the JSON can't tell 6/8 from 3/4. To keep the written form, use `fraction(6, 8)` (see “Fraction kept as written”).

### Plain JavaScript numbers

$$
1 + 0.5
$$

```ts run
add(1, 0.5);
```

Builders accept numbers in place of nodes. They become rationals with no style, so 0.5 is stored as 1/2 and the decimal form is lost.

### Decimal with a trailing zero

$$
0.50
$$

```ts run
decimal("0.50");
```

The value is 1/2; the style records only the formatting choice, 2 places, which is more than the value needs.

### Negative decimal

$$
-2.75
$$

```ts run
decimal("-2.75");
```

### Fraction kept as written

$$
\frac{2}{4}
$$

```ts run
fraction(2, 4);
```

The value reduces to 1/2. The style keeps a scale of 2 (both parts as written are twice the value's), so a checker can tell the student didn't simplify.

### Negative fraction

$$
-\frac{3}{4}
$$

```ts run
rational(-3, 4);
```

By default a negative fraction has its minus outside the bar.

### Minus on the numerator

$$
\frac{-3}{4}
$$

```ts run
fraction(-3, 4);
```

The style records sign: "numerator".

### Mixed number

$$
1\tfrac{1}{2}
$$

```ts run
mixed(1, 1, 2);
```

### Negative mixed number

$$
-2\tfrac{1}{3}
$$

```ts run
mixed(-2, 1, 3);
```

A negative whole part negates the whole number: −(2 + 1/3), not −2 + 1/3.

### Percent

$$
12.5\%
$$

```ts run
percent("12.5");
```

The value is 1/8.

### Scientific notation

$$
6.022 \times 10^{23}
$$

```ts run
scientific("6.022", 23);
```

### Scientific notation, negative exponent

$$
1.60 \times 10^{-19}
$$

```ts run
scientific("1.60", -19);
```

### Approximate number

$$
\approx 3.14159
$$

```ts run
approximate("3.14159");
```

Not exact, unlike every rational. Significant digits are counted from the value.

### Approximate number with leading zeros

$$
\approx 0.00120
$$

```ts run
approximate("0.00120");
```

Leading zeros aren't significant; the trailing zero is.

### Approximate number, given precision

$$
\approx 2.7
$$

```ts run
approximate(2.7, 2);
```

### Approximate number in scientific style

$$
\approx 6.022 \times 10^{23}
$$

```ts run
withStyle(approximate("602200000000000000000000", 4), {
  notation: "scientific",
});
```

There's no builder argument for this style, so `withStyle`() adds it.

## Symbols

A symbol, built with `symbol`, is a name with no fixed meaning. Whether it is a variable, a function, or an indexed family is up to a context, not the tree.

### Single letter

$$
x
$$

```ts run
symbol("x");
```

### Greek letter

$$
\theta
$$

```ts run
symbol("θ");
```

### Word

$$
\mathit{speed}
$$

```ts run
symbol("speed");
```

### Emoji

$$
\text{🍎}
$$

```ts run
symbol("🍎");
```

Any Unicode string is a name.

### Strings stand for symbols

$$
x + y
$$

```ts run
add("x", "y");
```

Builders turn a string into a symbol, so "x" is `symbol("x")`.

### Numeric subscript

$$
x_1
$$

```ts run
symbol("x", 1);
```

Whether x₁ is its own variable or entry 1 of x is decided by context. See Context.

### Symbolic subscript

$$
a_n
$$

```ts run
symbol("a", "n");
```

### Expression as a subscript

$$
a_{n+1}
$$

```ts run
symbol("a", add("n", 1));
```

### Word subscript

$$
v_{\text{max}}
$$

```ts run
symbol("v", "max");
```

## Known constants

Names with a fixed meaning that no context can rebind: numbers, number sets, and built-in functions. Each is available as `constants.<name>`.

### Pi

$$
\pi
$$

```ts run
constants.pi;
```

### Euler's number

$$
e
$$

```ts run
constants.e;
```

### The imaginary unit

$$
i
$$

```ts run
constants.i;
```

### Infinity

$$
\infty
$$

```ts run
constants.infinity;
```

### The real numbers

$$
\mathbb{R}
$$

```ts run
constants.reals;
```

### The complex numbers

$$
\mathbb{C}
$$

```ts run
constants.complexes;
```

### The rational numbers

$$
\mathbb{Q}
$$

```ts run
constants.rationals;
```

### The integers

$$
\mathbb{Z}
$$

```ts run
constants.integers;
```

### The natural numbers

$$
\mathbb{N}
$$

```ts run
constants.naturals;
```

### Sine

$$
\sin
$$

```ts run
constants.sin;
```

### Cosine

$$
\cos
$$

```ts run
constants.cos;
```

### Tangent

$$
\tan
$$

```ts run
constants.tan;
```

### Secant

$$
\sec
$$

```ts run
constants.sec;
```

### Cosecant

$$
\csc
$$

```ts run
constants.csc;
```

### Cotangent

$$
\cot
$$

```ts run
constants.cot;
```

### Inverse sine

$$
\arcsin
$$

```ts run
constants.arcsin;
```

### Inverse cosine

$$
\arccos
$$

```ts run
constants.arccos;
```

### Inverse tangent

$$
\arctan
$$

```ts run
constants.arctan;
```

### Natural logarithm

$$
\ln
$$

```ts run
constants.ln;
```

### Logarithm

$$
\log
$$

```ts run
constants.log;
```

### Exponential function

$$
\exp
$$

```ts run
constants.exp;
```

## Arithmetic

Operations are apply nodes naming an operator id: `add`, `subtract`, `multiply`, `divide`, `negate`, `plusMinus`, `power`, `sqrt`, `root`, `abs` and `factorial` build them, and `apply` builds one for any id. `grouped` records brackets as they were written. Trees are structural: nothing is flattened, reordered, or simplified.

### Addition

$$
x + 1
$$

```ts run
add("x", 1);
```

### Addition of many terms

$$
a + b + c
$$

```ts run
add("a", "b", "c");
```

add is n-ary: one node with three arguments.

### Nested addition

$$
a + b + c
$$

```ts run
add(add("a", "b"), "c");
```

Looks the same as the one above, but it's a different tree. Structs don't flatten.

### Adding zero is kept

$$
x + 0
$$

```ts run
add("x", 0);
```

Simplifying is compute's job.

### Subtraction

$$
x - y
$$

```ts run
subtract("x", "y");
```

A sum with a negated term: `add(x, negate(y))`. A negative term after the first is written as subtraction.

### Polynomial

$$
3x^2 - 2x + 5
$$

```ts run
add(multiply(3, power("x", 2)), negate(multiply(2, "x")), 5);
```

One sum of three terms, whatever mix of + and − joins them.

### Negation

$$
-x
$$

```ts run
negate("x");
```

### Plus or minus

$$
x \pm 1
$$

```ts run
plusMinus("x", 1);
```

± is unary only: this is the sum x + (±1), the same shape as subtraction.

### Unary plus or minus

$$
\pm 3
$$

```ts run
plusMinus(3);
```

The `plusMinus` operator, which always has one argument.

### Both solutions at once

$$
x = \pm\sqrt{2}
$$

```ts run
eq("x", plusMinus(sqrt(2)));
```

### Multiplication with no style

$$
a \cdot b
$$

```ts run
multiply("a", "b");
```

### Implicit multiplication

$$
2x
$$

```ts run
multiply.implicit(2, "x");
```

multiply.implicit, .times, and .dot set the multiplication style.

### multiply.implicit is shorthand

$$
2x \qquad 2x
$$

```ts run
const a = multiply.implicit(2, "x");
const b = apply("multiply", [2, "x"], { sign: "implicit" });
({ equals: equals(a, b), identical: identical(a, b) });
```

The same node, built the long way.

### Times sign

$$
3 \times 4
$$

```ts run
multiply.times(3, 4);
```

### Dot

$$
3 \cdot 4
$$

```ts run
multiply.dot(3, 4);
```

### Division with no style

$$
\frac{x}{2}
$$

```ts run
divide("x", 2);
```

With no style, a quotient is written with a fraction bar. divide.slash and .obelus set its notation.

### Division with a slash

$$
x / 2
$$

```ts run
divide.slash("x", 2);
```

### Division with an obelus

$$
6 \div 3
$$

```ts run
divide.obelus(6, 3);
```

### Power

$$
x^2
$$

```ts run
power("x", 2);
```

### Tower of powers

$$
2^{3^2}
$$

```ts run
power(2, power(3, 2));
```

Powers group to the right, so the tower is 2^(3^2).

### Euler's identity, left side

$$
e^{i\pi}
$$

```ts run
power(constants.e, multiply.implicit(constants.i, constants.pi));
```

### Square root

$$
\sqrt{x}
$$

```ts run
sqrt("x");
```

`sqrt()` is `root()` with index 2. There is no separate square-root node.

### Cube root

$$
\sqrt[3]{8}
$$

```ts run
root(8, 3);
```

`root(radicand, index)`: the radicand comes first.

### Absolute value

$$
|x - 2|
$$

```ts run
abs(subtract("x", 2));
```

### Absolute value as a function

$$
\operatorname{abs}(x)
$$

```ts run
abs.function("x");
```

Bars are the default. abs.function sets the notation.

### Factorial

$$
n!
$$

```ts run
factorial("n");
```

### Explicit parentheses

$$
2(x + 1)
$$

```ts run
multiply.implicit(2, grouped(add("x", 1)));
```

`grouped()` records the parentheses in the style. Parentheses are the default; "square" and "curly" are the other options.

### Square brackets

$$
3[x - 2]
$$

```ts run
multiply.implicit(3, grouped(subtract("x", 2), "square"));
```

### Nested grouping symbols

$$
2\{3[4(x + 1)]\}
$$

```ts run
multiply.implicit(
  2,
  grouped(
    multiply.implicit(
      3,
      grouped(multiply.implicit(4, grouped(add("x", 1))), "square"),
    ),
    "curly",
  ),
);
```

Each level records which symbols it was written with.

### Redundant parentheses are kept

$$
(ab) + c
$$

```ts run
add(grouped(multiply.implicit("a", "b")), "c");
```

### Parentheses around a symbol

$$
(x)
$$

```ts run
grouped("x");
```

Any kind of node can be grouped, not only operator applications.

### Parentheses around a negative number

$$
2(-3)
$$

```ts run
multiply.implicit(2, grouped(integer(-3)));
```

### Quadratic formula

$$
\frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$

```ts run
divide(
  plusMinus(
    negate("b"),
    sqrt(subtract(power("b", 2), multiply.implicit(4, "a", "c"))),
  ),
  multiply.implicit(2, "a"),
);
```

## Operator registry

Apply nodes refer to operators by id. The definitions live in a registry, not in the tree, where `operatorDefinition` finds them, and say only what an operator means (arity, commutativity, associativity). How it's written belongs to each way of writing math; the optional debug fields are only for `toDebugString`.

### Some built-in operators

```ts run
Object.fromEntries(
  ["add", "multiply", "divide", "power"].map((id) => [
    id,
    operatorDefinition(id),
  ]),
);
```

Every context knows the built-in operators. A context can add more, or override one by reusing its id.

### Looking up an operator

```ts run
operatorDefinition("power");
```

### Looking up an unknown operator

```ts run
operatorDefinition("mod") ?? null;
```

Unknown ids give undefined unless a context defines them. See Context.

## Logic

`and`, `or` and `not` are operators like any other, written ∧, ∨ and ¬ unless their style asks for words. compute's `holds` tests them.

### And

$$
x > 0 \text{ and } x < 5
$$

```ts run
withStyle(and(gt("x", 0), lt("x", 5)), { notation: "words" });
```

Compare the chain 0 < x < 5 under Relations.

### Or

$$
x < -1 \text{ or } x > 1
$$

```ts run
withStyle(or(lt("x", -1), gt("x", 1)), { notation: "words" });
```

### Not

$$
\text{not } (x = 0)
$$

```ts run
withStyle(not(eq("x", 0)), { notation: "words" });
```

### Two solutions

$$
x = 2 \text{ or } x = -2
$$

```ts run
withStyle(or(eq("x", 2), eq("x", -2)), { notation: "words" });
```

## Relations

A relation is a chain of operands joined by =, ≠, <, ≤, >, ≥: `eq`, `ne`, `lt`, `le`, `gt` and `ge` build one link, and `chain` builds longer ones. An equation is a chain of length one. A `system` holds several relations at once.

### Equation

$$
2x + 3 = 7
$$

```ts run
eq(add(multiply.implicit(2, "x"), 3), 7);
```

### Not equal

$$
x \neq 0
$$

```ts run
ne("x", 0);
```

### Less than

$$
x < 5
$$

```ts run
lt("x", 5);
```

### Less than or equal

$$
x \le 5
$$

```ts run
le("x", 5);
```

### Greater than

$$
y > -1
$$

```ts run
gt("y", -1);
```

### Greater than or equal

$$
y \ge 0
$$

```ts run
ge("y", 0);
```

### Compound inequality

$$
1 < x \le 3
$$

```ts run
chain(1, "lt", "x", "le", 3);
```

One relation node with two operators and three operands.

### Chain of equalities

$$
a = b = c
$$

```ts run
chain("a", "eq", "b", "eq", "c");
```

### Function definition

$$
f(x) = x^2
$$

```ts run
eq(call("f", "x"), power("x", 2));
```

Just an equation with a call on the left. Nothing marks it as a definition.

### System of equations

$$
\begin{cases} x + y = 10 \\ x - y = 2 \end{cases}
$$

```ts run
system(eq(add("x", "y"), 10), eq(subtract("x", "y"), 2));
```

### System of inequalities

$$
\begin{cases} y \ge 0 \\ y < 2x + 1 \end{cases}
$$

```ts run
system(ge("y", 0), lt("y", add(multiply.implicit(2, "x"), 1)));
```

## Sets

Finite sets, intervals, and set-builder notation are nodes, built with `finiteSet`, `emptySet`, `interval` and `setBuilder`. Union, intersection, and difference are operators, built with `union`, `intersection` and `setDifference`.

### Finite set

$$
\{1, 2, 3\}
$$

```ts run
finiteSet(1, 2, 3);
```

### Solution set

$$
\{-2, 2\}
$$

```ts run
finiteSet(-2, 2);
```

### Empty set written with braces

$$
\{\}
$$

```ts run
finiteSet();
```

### Empty set written with ∅

$$
\varnothing
$$

```ts run
emptySet();
```

A finite set with no elements, styled. There's no separate empty-set kind.

### Half-open interval

$$
[0, 1)
$$

```ts run
interval("[", 0, 1, ")");
```

### Closed interval

$$
[a, b]
$$

```ts run
interval("[", "a", "b", "]");
```

### Unbounded interval

$$
(-\infty, 3]
$$

```ts run
interval("(", negate(constants.infinity), 3, "]");
```

### Open interval with outward square brackets

$$
]0, 1[
$$

```ts run
withStyle(interval("(", 0, 1, ")"), { openEnd: "outwardSquare" });
```

`interval()` takes no style, so `withStyle`() adds it.

### Union

$$
(-\infty, 0) \cup (0, \infty)
$$

```ts run
union(
  interval("(", negate(constants.infinity), 0, ")"),
  interval("(", 0, constants.infinity, ")"),
);
```

### Intersection

$$
A \cap B
$$

```ts run
intersection("A", "B");
```

### Set difference

$$
\mathbb{R} \setminus \{0\}
$$

```ts run
setDifference(constants.reals, finiteSet(0));
```

### Set-builder with a domain

$$
\{\, 2k \mid k \in \mathbb{Z} \,\}
$$

```ts run
setBuilder(multiply.implicit(2, "k"), [["k", constants.integers]]);
```

The even integers. k is bound by the set-builder.

### Set-builder with a condition

$$
\{\, x \in \mathbb{R} \mid x > 0 \,\}
$$

```ts run
setBuilder("x", [["x", constants.reals]], [gt("x", 0)]);
```

### Set-builder with no domain

$$
\{\, x \mid 0 < x < 1 \,\}
$$

```ts run
setBuilder("x", ["x"], [chain(0, "lt", "x", "lt", 1)]);
```

### Set-builder over points

$$
\{\, (x, y) \mid x^2 + y^2 = 1 \,\}
$$

```ts run
setBuilder(
  tuple("x", "y"),
  ["x", "y"],
  [eq(add(power("x", 2), power("y", 2)), 1)],
);
```

The unit circle. Two bindings, one condition.

## Functions

A `call` applies a function to arguments. The function can be a symbol, a built-in constant like sin, or a `lambda`. A `piecewise` value is given by cases, each with the condition it applies under.

### Call

$$
f(x)
$$

```ts run
call("f", "x");
```

### Call with several arguments

$$
g(x, y)
$$

```ts run
call("g", "x", "y");
```

### Built-in function

$$
\sin(x)
$$

```ts run
call(constants.sin, "x");
```

sin is a known constant applied with call, not an operator.

### Function without parentheses

$$
\sin x
$$

```ts run
call.bare(constants.sin, "x");
```

call.bare() records that the parentheses were left off. It takes one argument.

### sin x vs. sin(x)

$$
\sin x \qquad \sin(x)
$$

```ts run
const a = call.bare(constants.sin, "x");
const b = call(constants.sin, "x");
({ equals: equals(a, b), identical: identical(a, b) });
```

Leaving off the parentheses is style.

### Power of a function, exponent on the name

$$
\sin^2 x
$$

```ts run
power.onFunction(call.bare(constants.sin, "x"), 2);
```

Stored as (sin x)², with style recording that the 2 was written on sin.

### sin²x vs. (sin x)²

$$
\sin^2 x \qquad (\sin x)^2
$$

```ts run
const a = power.onFunction(call.bare(constants.sin, "x"), 2);
const b = power(grouped(call.bare(constants.sin, "x")), 2);
({ equals: equals(a, b), identical: identical(a, b) });
```

The same tree; only how it was written differs: where the exponent goes, and the parentheses around sin x.

### Pythagorean identity

$$
\sin^2\theta + \cos^2\theta = 1
$$

```ts run
eq(
  add(
    power.onFunction(call.bare(constants.sin, "θ"), 2),
    power.onFunction(call.bare(constants.cos, "θ"), 2),
  ),
  1,
);
```

### Inverse trig function

$$
\arctan(1)
$$

```ts run
call(constants.arctan, 1);
```

With no style, arcsin, arccos, and arctan are written with arc.

### Inverse trig function written with −1

$$
\sin^{-1}(x)
$$

```ts run
call(withStyle(constants.arcsin, { notation: "inverse" }), "x");
```

Still the constant arcsin; the style records the sin⁻¹ notation. Only arcsin, arccos, and arctan accept this style.

### arcsin vs. sin⁻¹

$$
\arcsin \qquad \sin^{-1}
$$

```ts run
const a = constants.arcsin;
const b = withStyle(constants.arcsin, { notation: "inverse" });
({ equals: equals(a, b), identical: identical(a, b) });
```

The same function written two ways.

### Logarithm

$$
\log(100)
$$

```ts run
call(constants.log, 100);
```

With no base, log is base 10.

### Logarithm with a base

$$
\log_2 8
$$

```ts run
call.bare(constants.log, 8, 2);
```

The base is the call's optional second argument.

### Natural log

$$
\ln(e)
$$

```ts run
call(constants.ln, constants.e);
```

### Exponential function

$$
\exp(x)
$$

```ts run
call(constants.exp, "x");
```

### Nested calls

$$
f(g(x))
$$

```ts run
call("f", call("g", "x"));
```

### Subscripted function

$$
f_1(x)
$$

```ts run
call(symbol("f", 1), "x");
```

### Lambda

$$
x \mapsto x^2 + 1
$$

```ts run
lambda(["x"], add(power("x", 2), 1));
```

Binds x in its body.

### Lambda of two variables

$$
(x, y) \mapsto x + y
$$

```ts run
lambda(["x", "y"], add("x", "y"));
```

### Calling a lambda

$$
(x \mapsto x^2)(3)
$$

```ts run
call(lambda(["x"], power("x", 2)), 3);
```

### Piecewise function

$$
f(x) = \begin{cases} -x & \text{if } x < 0 \\ x & \text{if } x \ge 0 \end{cases}
$$

```ts run
eq(
  call("f", "x"),
  piecewise([
    [negate("x"), lt("x", 0)],
    ["x", ge("x", 0)],
  ]),
);
```

The first case whose condition holds gives the value. Where none holds, there's no value.

### Piecewise function with an otherwise

$$
\begin{cases} \frac{1}{20} & \text{if } 20 \le x \le 40 \\ 0 & \text{otherwise} \end{cases}
$$

```ts run
piecewise([[fraction(1, 20), chain(20, "le", "x", "le", 40)]], 0);
```

`otherwise` is the value where no case applies. A last condition written out, like x ≥ 0 above, stays a case.

### A value on part of the line

$$
\begin{cases} x^2 & \text{if } x > 0 \end{cases}
$$

```ts run
piecewise([[power("x", 2), gt("x", 0)]]);
```

One case and no `otherwise` restricts where the expression has a value.

## Calculus

A `derivative` is of an expression with respect to a list of variables, one per differentiation, written d/dx, dy/dx, with primes or with dots. A function's derivative, f′, is a function itself, built with `functionDerivative`. A `limit` binds its variable in its body and may come from one side. An `integral` is of a body with respect to a variable, with bounds or without: a definite integral binds its variable, and an indefinite one doesn't. A `summation` is a sum in sigma notation and a `product` is the same with ∏, and each binds its index.

### Derivative

$$
\frac{d}{dx} x^2
$$

```ts run
derivative(power("x", 2), "x");
```

### Derivative as a fraction

$$
\frac{dy}{dx}
$$

```ts run
withStyle(derivative("y", "x"), { notation: "fraction" });
```

### Second derivative

$$
\frac{d^2y}{dx^2}
$$

```ts run
withStyle(derivative("y", "x", "x"), { notation: "fraction" });
```

One variable per differentiation: the order is how many there are.

### Mixed partial derivative

$$
\frac{\partial^2 f}{\partial x \, \partial y}
$$

```ts run
withStyle(derivative("f", "x", "y"), {
  notation: "fraction",
  partial: true,
});
```

∂ instead of d is style: the value is the same.

### Prime notation

$$
y''
$$

```ts run
withStyle(derivative("y", "x", "x"), { notation: "prime" });
```

Primes don't name the variable, so whoever builds this fills it in.

### Dot notation

$$
\dot{y}
$$

```ts run
withStyle(derivative("y", "t"), { notation: "dot" });
```

### A function's derivative

$$
f'(x)
$$

```ts run
call(functionDerivative("f"), "x");
```

f′ is a function, called on x. It isn't the derivative of f(x): f′(2x) is not d/dx f(2x).

### A function's fourth derivative

$$
f^{(4)}(x)
$$

```ts run
call(
  withStyle(functionDerivative("f", 4), { notation: "parenthesizedOrder" }),
  "x",
);
```

### Limit

$$
\lim_{x \to 0} \frac{\sin x}{x}
$$

```ts run
limit(divide(call.bare(constants.sin, "x"), "x"), "x", 0);
```

### One-sided limit

$$
\lim_{x \to 0^+} \ln x
$$

```ts run
limit(call.bare(constants.ln, "x"), "x", 0, "right");
```

The side changes the value, so it's part of the node, not style.

### Limit at infinity

$$
\lim_{x \to \infty} \frac{1}{x}
$$

```ts run
limit(divide(1, "x"), "x", constants.infinity);
```

### Indefinite integral

$$
\int x^2 \, dx
$$

```ts run
integral(power("x", 2), "x");
```

With no bounds, there's no bounds field at all.

### Definite integral

$$
\int_0^1 x^2 \, dx
$$

```ts run
integral(power("x", 2), "x", 0, 1);
```

The bounds are one object, lower and upper, so an integral has both or neither.

### Improper integral

$$
\int_1^\infty \frac{1}{x^2} \, dx
$$

```ts run
integral(divide(1, power("x", 2)), "x", 1, constants.infinity);
```

### Double integral

$$
\int \int xy \, dx \, dy
$$

```ts run
integral(integral(multiply("x", "y"), "x"), "y");
```

One integral inside another: the inner one is over x.

### Sum in sigma notation

$$
\sum_{n=1}^5 n^2
$$

```ts run
summation(power("n", 2), "n", 1, 5);
```

The index is bound in the body. A sum written out with + is built with `add` instead.

### Sum to a variable

$$
\sum_{k=1}^n k
$$

```ts run
summation("k", "k", 1, "n");
```

Either bound can be any expression. Here n is free and k is bound.

### Infinite series

$$
\sum_{n=0}^\infty \frac{1}{2^n}
$$

```ts run
summation(divide(1, power(2, "n")), "n", 0, constants.infinity);
```

### Product over an index

$$
\prod_{k=1}^n k
$$

```ts run
product("k", "k", 1, "n");
```

A `product` has the same parts as a `summation`. A product written out with × is built with `multiply` instead.

## Vectors, matrices, and tuples

Ordered collections: `vector`, `matrix` and `tuple`. A vector's orientation is meaning, since a row and a column multiply differently; brackets are style.

### Column vector

$$
\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}
$$

```ts run
vector([1, 2, 3]);
```

A vector is a column unless it says otherwise.

### Row vector

$$
\begin{bmatrix} 1 & 2 & 3 \end{bmatrix}
$$

```ts run
vector([1, 2, 3], "row");
```

### Vector in round brackets

$$
(x, y)
$$

```ts run
vector(["x", "y"], "row", { brackets: "round" });
```

Looks like the tuple below, but it's a vector.

### Vector in angle brackets

$$
\langle 3, 4 \rangle
$$

```ts run
vector([3, 4], "row", { brackets: "angle" });
```

### Matrix

$$
\begin{bmatrix} 1 & 2 \\ 3 & 4 \end{bmatrix}
$$

```ts run
matrix([
  [1, 2],
  [3, 4],
]);
```

### Matrix in round brackets

$$
\begin{pmatrix} 1 & 0 \\ 0 & 1 \end{pmatrix}
$$

```ts run
matrix(
  [
    [1, 0],
    [0, 1],
  ],
  { brackets: "round" },
);
```

### Non-square matrix of symbols

$$
\begin{bmatrix} a & b & c \\ d & e & f \end{bmatrix}
$$

```ts run
matrix([
  ["a", "b", "c"],
  ["d", "e", "f"],
]);
```

Note that "e" here is the symbol e, not Euler's number (that is constants.e).

### Point

$$
(1, 2)
$$

```ts run
tuple(1, 2);
```

A tuple is in round brackets unless its style says otherwise.

### Point in three dimensions

$$
(x, y, z)
$$

```ts run
tuple("x", "y", "z");
```

### A list with no brackets

$$
1, 2
$$

```ts run
tuple.bare(1, 2);
```

An answer such as “list the solutions”: a tuple with brackets: "none".

### A point in one more pair of brackets

$$
((1, 2))
$$

```ts run
grouped(tuple(1, 2));
```

A tuple's own brackets are its style; brackets around it are its grouping.

## Context

A context is a separate value saying what the symbols in a tree mean. It's passed alongside a tree, never stored in it, so the same tree can mean different things.

### A subscript as part of the name

$$
x_1 \text{ (unrelated to } x_2\text{)}
$$

```ts run
const context = {};
toDebugString(symbol("x", 1), context);
```

With no context, x₁ is a variable of its own, unrelated to x₂. The tree is the same in the next example; only the context differs.

### A subscript as an index

$$
x_1 = x[1]
$$

```ts run
const context = { indexed: ["x"] };
toDebugString(symbol("x", 1), context);
```

A context that lists x as `indexed` reads x₁ as entry 1 of x.

### A variable in the rationals

$$
x^2 = 2,\ x \in \mathbb{Q}
$$

```ts run
const context = {
  variables: [{ symbol: symbol("x"), domain: constants.rationals }],
};
toDebugString(eq(power("x", 2), 2), context);
```

The tree is the same in the next example. In a context where x is rational, x² = 2 has no solutions.

### A variable in the reals

$$
x^2 = 2,\ x \in \mathbb{R}
$$

```ts run
const context = {
  variables: [{ symbol: symbol("x"), domain: constants.reals }],
};
toDebugString(eq(power("x", 2), 2), context);
```

Where x is real, x² = 2 has the solutions x = ±√2.

### An operator the context doesn't define

$$
\operatorname{mod}(17, 5)
$$

```ts run
const context = {};
toDebugString(apply("mod", [17, 5]), context);
```

With no context, mod is an unknown operator, printed as id(args).

### An operator the context defines

$$
17 \bmod 5
$$

```ts run
const context = {
  operators: {
    mod: {
      id: "mod",
      debugSymbol: "mod",
      debugNotation: "infix",
      debugPrecedence: 60,
      arity: { min: 2, max: 2 },
      commutative: false,
      associative: false,
    },
  },
};
toDebugString(apply("mod", [17, 5]), context);
```

The tree is the same; the debug string follows the operator definition the context supplies. Without debug fields, an operator prints as id(args).

### f as a function

$$
f(x)
$$

```ts run
const context = { functions: [{ name: "f", parenthesesRequired: true }] };
call("f", "x");
```

A parser reading “f(x)” uses the context to build a call…

### f as a variable

$$
f(x)
$$

```ts run
const context = {
  variables: [{ symbol: symbol("f") }, { symbol: symbol("x") }],
};
multiply.implicit("f", grouped("x"));
```

…or, when f is a variable, a product, with the parentheses around x kept as grouping.

### A custom operator for binomial coefficients

$$
\binom{n}{k}
$$

```ts run
const context = {
  operators: {
    choose: {
      id: "choose",
      arity: { min: 2, max: 2 },
      commutative: false,
      associative: false,
    },
  },
};
apply("choose", ["n", "k"]);
```

## Building and restyling

Helpers for turning values into nodes (`toNode`), reading a rational's parts (`rationalParts`), and changing how a node was written (`withStyle`).

### toNode with a decimal number

$$
0.75
$$

```ts run
toNode(0.75);
```

Becomes 3/4 with no style.

### toNode with a bigint

$$
2^{64}
$$

```ts run
toNode(18446744073709551616n);
```

### toNode with a string

$$
y
$$

```ts run
toNode("y");
```

### Restyle a fraction as a decimal

$$
\frac{2}{4} \quad\longrightarrow\quad 0.5
$$

```ts run
const before = fraction(2, 4);
({
  before,
  after: withStyle(before, { notation: "decimal" }),
});
```

The value is unchanged, and the decimal's digits are worked out from it, so the style can't disagree with the value.

### rationalParts

```ts run
rationalParts(fraction(6, 4));
```

A rational's value as bigints, ready for arithmetic. Rationals store strings so any size survives JSON; code doing math (like compute) reads them out with this and builds the result with rational.

### rational from bigints

$$
-\frac{1}{3}
$$

```ts run
rational(2n, -6n);
```

The way back from bigint arithmetic to a node (the reverse of `rationalParts`). Reduces, and moves the sign to the numerator. Add a style with `withStyle`.

## Equality

`equals` compares trees ignoring style; `identical` also compares style. Both are structural, not mathematical.

### Unreduced fraction vs. reduced rational

$$
\frac{2}{4} \qquad \frac{1}{2}
$$

```ts run
const a = fraction(2, 4);
const b = rational(1, 2);
({ equals: equals(a, b), identical: identical(a, b) });
```

Same value, written differently.

### Decimal vs. fraction

$$
0.5 \qquad \frac{1}{2}
$$

```ts run
const a = decimal("0.5");
const b = fraction(1, 2);
({ equals: equals(a, b), identical: identical(a, b) });
```

### Trailing zero

$$
0.50 \qquad 0.5
$$

```ts run
const a = decimal("0.50");
const b = decimal("0.5");
({ equals: equals(a, b), identical: identical(a, b) });
```

### Order of terms

$$
x + 1 \qquad 1 + x
$$

```ts run
const a = add("x", 1);
const b = add(1, "x");
({ equals: equals(a, b), identical: identical(a, b) });
```

Canonical isn't simplified: commutativity isn't applied.

### A minus on a number

$$
-3 \qquad -3
$$

```ts run
const a = integer(-3);
const b = negate(3);
({ equals: equals(a, b), identical: identical(a, b) });
```

The minus folds into the number, so these are one node. `negate(-3)` stays a negation, so 3 − −3 keeps both signs.

### Subtraction vs. adding a negation

$$
x - y \qquad x + -y
$$

```ts run
const a = subtract("x", "y");
const b = add("x", withStyle(negate("y"), { afterPlus: true }));
({ equals: equals(a, b), identical: identical(a, b) });
```

One sum either way. `afterPlus` on the negation records the + −.

### Division vs. fraction

$$
2 / 4 \qquad \frac{2}{4}
$$

```ts run
const a = divide(2, 4);
const b = fraction(2, 4);
({ equals: equals(a, b), identical: identical(a, b) });
```

An operation on two numbers vs. one number.

### Parentheses

$$
(x + 1) \qquad x + 1
$$

```ts run
const a = grouped(add("x", 1));
const b = add("x", 1);
({ equals: equals(a, b), identical: identical(a, b) });
```

Parentheses are style.

### Parentheses vs. square brackets

$$
(x + 1) \qquad [x + 1]
$$

```ts run
const a = grouped(add("x", 1));
const b = grouped(add("x", 1), "square");
({ equals: equals(a, b), identical: identical(a, b) });
```

Which grouping symbols were used is style too.

### Flat vs. nested

$$
a + b + c \qquad a + b + c
$$

```ts run
const a = add("a", "b", "c");
const b = add(add("a", "b"), "c");
({ equals: equals(a, b), identical: identical(a, b) });
```

### Point vs. open interval

$$
(1, 2) \qquad (1, 2)
$$

```ts run
const a = tuple(1, 2);
const b = interval("(", 1, 2, ")");
({ equals: equals(a, b), identical: identical(a, b) });
```

## Paths and traversal

A path is the property names and indices from a root to a node inside it. Diagnostics will use paths to point at part of an answer. `visit` walks a tree with each node's path, `nodeAt` and `children` read it, and `replaceAt` and `mapNodes` rebuild it. `freeSymbols` lists the symbols a tree doesn't bind, and `substitute` and `substituteAll` put values in for them.

### Every node in an equation

$$
2x + 1 = y_2
$$

```ts run
const tree = eq(add(multiply.implicit(2, "x"), 1), symbol("y", 2));
const nodes = [];
visit(tree, (node, path) => {
  nodes.push({ path, kind: node.kind, node: toDebugString(node) });
});
nodes;
```

### Paths into a matrix

$$
\begin{bmatrix} 1 & x \\ y & 4 \end{bmatrix}
$$

```ts run
const tree = matrix([
  [1, "x"],
  ["y", 4],
]);
const nodes = [];
visit(tree, (node, path) => {
  nodes.push({ path, kind: node.kind, node: toDebugString(node) });
});
nodes;
```

### Paths into a set-builder

$$
\{\, 2k \mid k \in \mathbb{Z},\ k > 0 \,\}
$$

```ts run
const tree = setBuilder(
  multiply.implicit(2, "k"),
  [["k", constants.integers]],
  [gt("k", 0)],
);
const nodes = [];
visit(tree, (node, path) => {
  nodes.push({ path, kind: node.kind, node: toDebugString(node) });
});
nodes;
```

### nodeAt

```ts run
nodeAt(eq(add("x", 1), 5), ["operands", 0, "args", 1]);
```

The 1 in x + 1 = 5.

### children

```ts run
children(interval("[", 0, "b", ")"));
```

Each direct child with the path to it.

### Free symbols of an expression

$$
x^2 + y
$$

```ts run
freeSymbols(add(power("x", 2), "y"));
```

### A lambda binds its parameters

$$
x \mapsto x + y
$$

```ts run
freeSymbols(lambda(["x"], add("x", "y")));
```

x is bound; y is free.

### A set-builder binds its variables

$$
\{\, x \in A \mid x > a \,\}
$$

```ts run
freeSymbols(setBuilder("x", [["x", "A"]], [gt("x", "a")]));
```

The domain A is outside the binding, so it is free.

### A limit binds its variable in its body

$$
\lim_{x \to a} x^2
$$

```ts run
freeSymbols(limit(power("x", 2), "x", "a"));
```

The point a is outside the binding, so it is free.

### A derivative doesn't bind its variable

$$
\frac{d}{dx} (x^2 + c)
$$

```ts run
freeSymbols(derivative(add(power("x", 2), "c"), "x"));
```

Its value, 2x, depends on x, so x stays free.

### A definite integral binds its variable

$$
\int_0^a x t \, dx
$$

```ts run
freeSymbols(integral(multiply("x", "t"), "x", 0, "a"));
```

Its value, a²t/2, doesn't depend on x. The bounds are outside the binding, so a is free.

### An indefinite integral doesn't bind its variable

$$
\int x \, dx
$$

```ts run
freeSymbols(integral("x", "x"));
```

Its value, x²/2 + C, depends on x, so x stays free, as for a derivative.

### Same name, bound inside and free outside

$$
(x \mapsto x)(x)
$$

```ts run
freeSymbols(call(lambda(["x"], "x"), "x"));
```

### replaceAt

$$
x + 1 = 5 \quad\longrightarrow\quad x + 2 = 5
$$

```ts run
const before = eq(add("x", 1), 5);
({
  before,
  after: replaceAt(before, ["operands", 0, "args", 1], integer(2)),
});
```

### mapNodes: substitute x = 3

$$
x^2 + x \quad\longrightarrow\quad 3^2 + 3
$$

```ts run
const before = add(power("x", 2), "x");
({
  before,
  after: mapNodes(before, (node) =>
    node.kind === "symbol" && node.name === "x" ? integer(3) : node,
  ),
});
```

### substitute respects binders

$$
x + (x \mapsto x^2) \quad\longrightarrow\quad 3 + (x \mapsto x^2)
$$

```ts run
const before = add("x", lambda(["x"], power("x", 2)));
({ before, after: substitute(before, "x", 3) });
```

Unlike replacing symbols with `mapNodes`, substitute leaves bound symbols alone.

### substitute renames to avoid capture

$$
\lim_{x \to 2} a x \quad\longrightarrow\quad \lim_{x_1 \to 2} x \, x_1
$$

```ts run
const before = limit(multiply("a", "x"), "x", 2);
({ before, after: substitute(before, "a", "x") });
```

Putting x in for a would be captured by the limit's x, so that x is renamed first.

### substitute gives the shape builders do

$$
x - n \quad\longrightarrow\quad x - 2
$$

```ts run
const before = subtract("x", "n");
const after = substitute(before, "n", 2);
({ before, after, same: equals(after, subtract("x", 2)) });
```

The minus on n joins the number put in for it, as it does when the builders write x − 2.

### substitute into a definite integral

$$
\int_0^b a x \, dx \quad\longrightarrow\quad \int_0^2 a x \, dx
$$

```ts run
const before = integral(multiply("a", "x"), "x", 0, "b");
({ before, after: substitute(before, "b", 2) });
```

The bound b is free, so it's replaced; the bound x inside is left alone.

### substituteAll replaces at once

$$
x + y \quad\longrightarrow\quad y + x
$$

```ts run
const before = add("x", "y");
({
  before,
  after: substituteAll(before, [
    [symbol("x"), symbol("y")],
    [symbol("y"), symbol("x")],
  ]),
});
```

## Reported by validate

Builders never throw on math that has no meaning (structs ADR 0003): they build the node as written, and `validate(node, context)` lists what's wrong with it, each problem at its path. A parsed tree has no problems.

### Zero denominator

$$
\frac{1}{0}
$$

```ts run
fraction(1, 0);
```

A rational over zero has no meaning, so fraction builds the division 1 / 0 it was written as. That's a well-formed tree: its value being undefined is compute's business, so validate reports nothing.

### Ragged matrix

```ts run
validate(matrix([[1, 2], [3]]));
```

### Unfinished chain

```ts run
validate(chain(1, "lt"));
```

### A derivative with no variable

```ts run
validate(derivative(power("x", 2)));
```

### A function's derivative of order 0

```ts run
validate(functionDerivative("f", 0));
```

The order is a positive whole number.

### A piecewise value with no cases

```ts run
validate(piecewise([], 0));
```

### Wrong number of arguments

$$
1^{2^{3}}?
$$

```ts run
validate(apply("power", [1, 2, 3]));
```

### Unknown operator

$$
\operatorname{frobnicate}(x)
$$

```ts run
validate(apply("frobnicate", ["x"]));
```

A context can define it: validate checks against the context's operators as well as the built-ins.

### A decimal that never ends

$$
\frac{1}{3} \text{ as a decimal}
$$

```ts run
validate(withStyle(rational(1, 3), { notation: "decimal" }));
```

Style can't disagree with the value, but it can ask for a decimal that never ends. Printers fall back to the default spelling.

### Too few decimal places

$$
0.2?
$$

```ts run
validate(withStyle(rational(1, 4), { notation: "decimal", places: 1 }));
```

### Interval with its ends crossed

$$
[5, 1]
$$

```ts run
validate(interval("[", 5, 1, "]"));
```

### Exponent on a function that isn't one

$$
x^2
$$

```ts run
validate(withStyle(power("x", 2), { onFunction: true }));
```

power.`onFunction`() only accepts a call, but `withStyle`() can put the style on any power. The printer ignores it.

### ∅ with elements

$$
\{1\}
$$

```ts run
validate(withStyle(finiteSet(1), { emptySymbol: true }));
```

### A problem deep in a tree

$$
1 + 2^{x \cdot ?}
$$

```ts run
validate(add(1, power(2, apply("multiply", ["x"]))));
```

Each problem's path leads from the root to the node it's about.

## Rejected by builders

Builders still throw on a malformed literal, a mistake in the calling code that no node could stand for, and `substitute` throws on a replacement it can't make. A parselet never meets these: it passes builders only what its grammar matched.

### Malformed decimal

```ts run throws
decimal("1.2.3");
```

### Non-integer passed as an integer

```ts run throws
integer("1.5");
```

### Unsafe JavaScript integer

```ts run throws
integer(2 ** 60);
```

Pass a string or bigint for large integers.

### Infinity as a number

```ts run throws
add(1, Infinity);
```

Use constants.infinity.

### Substituting before differentiating

$$
\frac{d}{dx} x^2 \text{ at } x = 3
$$

```ts run throws
substitute(derivative(power("x", 2), "x"), "x", 3);
```

d/dx x² at 3 is 6, not d/dx 9. Differentiate first.

### Substituting into an indefinite integral

$$
\int x \, dx \text{ at } x = 3
$$

```ts run throws
substitute(integral("x", "x"), "x", 3);
```

∫ x dx at 3 is 9/2 + C, not ∫ 3 d3. Integrate first.

## Accepted without checks

Structs that are built without complaint, and that validate doesn't report either, even though they may not make sense. Listed so the gaps are visible.

### Style for a different operator

$$
a + b
$$

```ts run
apply("add", ["a", "b"], { sign: "dot", notation: "obelus" });
```

Each operator's style is typed, so TypeScript rejects this, but nothing checks it at runtime.

### Calling a number

$$
3(x)
$$

```ts run
call(3, "x");
```

## Not yet representable

Common school math that structs has no node, operator, or relation for yet. Some could be added through a context's custom operators; that's noted where it applies.

### Sums over a set or a condition

$$
\sum_{x \in S} x \qquad \sum_{d \mid n} d
$$

Structs has no way to represent this yet.

A `summation` only steps its index by one from a lower bound to an upper one, and so does a `product`.

### Set membership and subsets

$$
x \in A \qquad A \subseteq B
$$

Structs has no way to represent this yet.

Relations only cover =, ≠, <, ≤, >, ≥.

### Approximately equal

$$
\pi \approx 3.14
$$

Structs has no way to represent this yet.

No ≈ relation operator.

### Congruence

$$
a \equiv b \pmod{n}
$$

Structs has no way to represent this yet.

### Inverse functions and composition

$$
f^{-1}(x) \qquad (f \circ g)(x) \qquad \sec^{-1} x
$$

Structs has no way to represent this yet.

`power(f, -1)` would mean 1/f. Composition could be a context operator. sin⁻¹, cos⁻¹, and tan⁻¹ are styles of arcsin, arccos, and arctan (see Functions), but there is no arcsec, arccsc, or arccot.

### Function signatures

$$
f : \mathbb{R} \to \mathbb{R}
$$

Structs has no way to represent this yet.

### Repeating decimals

$$
0.\overline{3}
$$

Structs has no way to represent this yet.

The value is the rational 1/3, but no rational style records the repeating digits.

### Units and degrees

$$
5\,\text{m/s} \qquad 30^\circ
$$

Structs has no way to represent this yet.

### Ratios

$$
3 : 4
$$

Structs has no way to represent this yet.

### Floor, ceiling, and similar functions

$$
\lfloor x \rfloor \quad \lceil x \rceil \quad \gcd(a, b) \quad \binom{n}{k}
$$

Structs has no way to represent this yet.

Not built in. A context can define them as custom operators (see Context).

### Matrix operations

$$
A^{T} \qquad \det A \qquad A^{-1}
$$

Structs has no way to represent this yet.

Not built in. A context can define transpose and det.

### Cross product

$$
\vec{u} \times \vec{v}
$$

Structs has no way to represent this yet.

multiply.times("u", "v") prints the same ×, but multiply is registered as commutative and the cross product isn't. It needs its own operator, which a context can define for now.

### Sequences and ellipses

$$
\{1, 2, 3, \ldots\} \qquad a_1, a_2, \ldots, a_n
$$

Structs has no way to represent this yet.
