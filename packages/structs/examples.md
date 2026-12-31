---
description: Examples of how Bamboo represents math as structs, from whole numbers to integrals, and of how to build, compare and search them.
---

# Structs examples

A struct is a plain JavaScript object that describes what a piece of math means, such as "x plus 1". These pages show the struct for each kind of math, and the function that builds it.

Each example shows the math, the code that builds it, and the JSON the code returns. The code is run whenever the docs are built, so the JSON is always what you'd get yourself.

## Numbers

Structs keep numbers exact. A number such as 0.5 is stored as the fraction 1/2 in lowest terms, with its numerator and denominator as strings, so nothing is rounded however large or precise it is. `integer` and `rational` build these exact numbers.

How a number was written is stored beside its value, as its style, so 0.5, 50% and 2/4 all have the value 1/2 but can still be told apart. `decimal`, `fraction`, `mixed`, `percent` and `scientific` build numbers written in those ways.

For a number that's only known to some significant digits, such as a rounded result, use `approximate`.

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

The minus sign is stored in the numerator. `negate(7)` builds this same number, since negating a number changes the number itself instead of adding an operation around it.

### Integer beyond JavaScript's safe range

$$
123456789012345678901234567890
$$

```ts run
integer("123456789012345678901234567890");
```

Pass a large integer as a string. Its digits are stored as a string too, so none are lost when the struct is saved as JSON.

### Rational with no style

$$
\frac{3}{4}
$$

```ts run
rational(6, 8);
```

`rational()` keeps only the reduced value, 3/4, and forgets that you wrote 6/8. To remember how it was written, use `fraction(6, 8)` (see “Fraction kept as written”).

### Plain JavaScript numbers

$$
1 + 0.5
$$

```ts run
add(1, 0.5);
```

You can pass ordinary numbers to any function that builds a struct. They become exact numbers with no style, so 0.5 is stored as 1/2, without a record that it was written as a decimal.

### Decimal with a trailing zero

$$
0.50
$$

```ts run
decimal("0.50");
```

The value is 1/2. The style records that it was written with 2 decimal places, which is one more than the value needs.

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

The value is reduced to 1/2. The style's `scale` of 2 says that both parts were written twice as large, so you can tell that a student didn't simplify.

### Negative fraction

$$
-\frac{3}{4}
$$

```ts run
rational(-3, 4);
```

A negative fraction is written with its minus sign in front, unless its style says otherwise.

### Minus on the numerator

$$
\frac{-3}{4}
$$

```ts run
fraction(-3, 4);
```

The value is the same as `rational(-3, 4)`. The style's `sign: "numerator"` records where the minus sign was written.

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

The minus sign applies to the whole number, fraction included: this is −(2 + 1/3), not −2 + 1/3.

### Percent

$$
12.5\%
$$

```ts run
percent("12.5");
```

The value is stored as 1/8, and the style records that it was written as a percent.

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

This is a rounded value, not an exact one. The number of significant digits, here 6, is counted from the digits you give.

### Approximate number with leading zeros

$$
\approx 0.00120
$$

```ts run
approximate("0.00120");
```

This has 3 significant digits. The zeros at the start only place the decimal point, so they don't count, but the zero at the end does.

### Approximate number, given precision

$$
\approx 2.7
$$

```ts run
approximate(2.7, 2);
```

The second argument is the number of significant digits, for when you have the value as a JavaScript number.

### Approximate number in scientific style

$$
\approx 6.022 \times 10^{23}
$$

```ts run
withStyle(approximate("602200000000000000000000", 4), {
  notation: "scientific",
});
```

`approximate` has no option for scientific notation, so `withStyle` adds it afterward.

## Symbols

A symbol is a name in a piece of math, such as x, θ or “speed”. You build one with `symbol`.

The symbol doesn't say what its name stands for. Whether f is a variable or a function, for example, is described separately, in a context that you pass alongside the math. See [Context](/reference/structs/examples/context).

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

A name can be any text, emoji included.

### Strings stand for symbols

$$
x + y
$$

```ts run
add("x", "y");
```

The functions that build structs turn a string into a symbol, so "x" is short for `symbol("x")`.

### Numeric subscript

$$
x_1
$$

```ts run
symbol("x", 1);
```

The struct doesn't say whether x₁ is a variable of its own or entry 1 of a list x. A [context](/reference/structs/examples/context) decides that.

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

Some names always mean the same thing: numbers such as π, sets of numbers such as ℝ, and functions such as sin. They're ready-made structs, available as `constants.<name>`.

They're separate from symbols, so nothing can give them another meaning. `constants.e` is Euler's number, while `symbol("e")` is just a variable named e.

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

Each operation has a function that builds it: `add`, `subtract`, `multiply`, `divide`, `negate`, `plusMinus`, `power`, `sqrt`, `root`, `abs` and `factorial`. They all make the same kind of struct, which holds the operator's name and its arguments. `apply` builds one from any operator's name, including operators you define yourself.

Brackets are only recorded if you ask for them, with `grouped`. Operations are never reordered or worked out, so the struct matches the math you wrote. To simplify, use the compute package.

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

A sum can have any number of terms. This is one operation with three arguments.

### Nested addition

$$
a + b + c
$$

```ts run
add(add("a", "b"), "c");
```

This builds the same struct as the sum above. `add` turns a sum inside a sum into one longer sum. To keep the inner sum separate, put it in brackets with `grouped`.

### Adding zero is kept

$$
x + 0
$$

```ts run
add("x", 0);
```

Structs record the math as it was written. To simplify it, use `simplifyArithmetic` from the compute package.

### Subtraction

$$
x - y
$$

```ts run
subtract("x", "y");
```

There's no separate subtraction operator. This is stored as a sum, x + (−y), and it's displayed with a minus sign.

### Polynomial

$$
3x^2 - 2x + 5
$$

```ts run
add(multiply(3, power("x", 2)), negate(multiply(2, "x")), 5);
```

This is a single sum of three terms, even though it's written with both − and +.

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

This is stored as x + (±1), a sum whose second term is ±1, in the same way that subtraction is stored.

### Unary plus or minus

$$
\pm 3
$$

```ts run
plusMinus(3);
```

With one argument, `plusMinus` puts ± in front of it.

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

Nothing here says how the product was written, so Bamboo chooses a sign, or none, when it's displayed.

### Implicit multiplication

$$
2x
$$

```ts run
multiply.implicit(2, "x");
```

Implicit multiplication has no sign at all. `multiply.implicit`, `multiply.times` and `multiply.dot` record which way a product was written.

### multiply.implicit is shorthand

$$
2x \qquad 2x
$$

```ts run
const a = multiply.implicit(2, "x");
const b = apply("multiply", [2, "x"], { sign: "implicit" });
({ equals: equals(a, b), identical: identical(a, b) });
```

Both lines build the same struct. The second one spells out the operator and its style.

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

Division is displayed with a fraction bar unless you ask for something else. `divide.slash` and `divide.obelus` record the other ways to write it.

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

Powers are worked out from the top down, so this tower means 2^(3^2).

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

A square root is stored as a root with index 2, so `sqrt("x")` is the same as `root("x", 2)`.

### Cube root

$$
\sqrt[3]{8}
$$

```ts run
root(8, 3);
```

The first argument is what's under the root sign, and the second is which root to take.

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

Absolute values are displayed with bars by default. `abs.function` records that this one was written as abs(x).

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

`grouped` records that there were parentheses here. For other brackets, pass "square" or "curly" as the second argument.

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

Each pair of brackets records which kind it is.

### Redundant parentheses are kept

$$
(ab) + c
$$

```ts run
add(grouped(multiply.implicit("a", "b")), "c");
```

These parentheses don't change the meaning, but they're kept because someone wrote them.

### Parentheses around a symbol

$$
(x)
$$

```ts run
grouped("x");
```

Anything can go in brackets, even a single symbol.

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

An operation such as x + 1 refers to its operator by name, `"add"`. What that name means is kept in a separate list of definitions, and `operatorDefinition` looks one up. You'd use it to ask how many arguments an operator takes, or whether their order matters.

A definition says nothing about how to display the operator, since that depends on the format, such as LaTeX. Its fields that start with `debug` are only used by `toDebugString`, which writes a struct as text for you to inspect.

### Some built-in operators

```ts run
Object.fromEntries(
  ["add", "multiply", "divide", "power"].map((id) => [
    id,
    operatorDefinition(id),
  ]),
);
```

These operators are always available. A context can add more, or replace one by using the same name.

### Looking up an operator

```ts run
operatorDefinition("power");
```

### Looking up an unknown operator

```ts run
operatorDefinition("mod") ?? null;
```

The result is `undefined` when nothing defines the operator (it's turned into `null` here to show it). You can define your own in a [context](/reference/structs/examples/context).

## Logic

`and`, `or` and `not` combine conditions, such as “x > 0 and x < 5”. They're operators, built in the same way as addition.

They're displayed as the symbols ∧, ∨ and ¬, unless their style asks for words, as it does in these examples. To find out whether a condition is true, use `holds` from the compute package.

### And

$$
x > 0 \text{ and } x < 5
$$

```ts run
withStyle(and(gt("x", 0), lt("x", 5)), { notation: "words" });
```

The same condition is often written as a chain, 0 < x < 5. A chain is a different struct: see [Relations](/reference/structs/examples/relations).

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

A relation compares two or more things with =, ≠, <, ≤, > or ≥. Equations and inequalities are both relations.

`eq`, `ne`, `lt`, `le`, `gt` and `ge` each compare two things. `chain` compares several in a row, as in 1 < x ≤ 3. `system` groups several relations that all have to be true at once.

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

This is a single relation, with three values and the two signs between them.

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

This is an ordinary equation with f(x) on its left side. Nothing in the struct marks it as a definition.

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

There are three ways to describe a set. `finiteSet` lists its elements, and `emptySet` is the set with none. `interval` gives a range of numbers. `setBuilder` describes the elements by a rule, such as “all x where x > 0”.

`union`, `intersection` and `setDifference` combine sets.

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

This is the same empty set as `finiteSet()`. Its style records that it was written as ∅ instead of {}.

### Half-open interval

$$
[0, 1)
$$

```ts run
interval("[", 0, 1, ")");
```

The brackets go around the two ends, in the order you'd write them. A square bracket includes its end, and a round one leaves it out.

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

Some countries write open intervals this way. `interval` has no option for it, so `withStyle` adds it afterward.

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

This is the set of even integers. The first argument is what each element looks like, and the second says that k can be any integer.

### Set-builder with a condition

$$
\{\, x \in \mathbb{R} \mid x > 0 \,\}
$$

```ts run
setBuilder("x", [["x", constants.reals]], [gt("x", 0)]);
```

The third argument lists the conditions that x has to meet.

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

This is the unit circle. It uses two variables, x and y, and one condition.

## Functions

`call` applies a function to its arguments, as in f(x). The function can be a name such as f, a built-in function such as sin, or a function written out in place, which you build with `lambda`.

`piecewise` builds a value that's defined by cases, each with the condition it applies under.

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

Built-in functions such as sin are found in `constants`, and you call them like any other function.

### Function without parentheses

$$
\sin x
$$

```ts run
call.bare(constants.sin, "x");
```

`call.bare` records that the parentheses were left off. It takes a single argument.

### sin x vs. sin(x)

$$
\sin x \qquad \sin(x)
$$

```ts run
const a = call.bare(constants.sin, "x");
const b = call(constants.sin, "x");
({ equals: equals(a, b), identical: identical(a, b) });
```

These mean the same thing, so they're equal. They aren't identical, because one was written without parentheses.

### Power of a function, exponent on the name

$$
\sin^2 x
$$

```ts run
power.onFunction(call.bare(constants.sin, "x"), 2);
```

This is stored as the square of sin x. The style records that the 2 was written on sin.

### sin²x vs. (sin x)²

$$
\sin^2 x \qquad (\sin x)^2
$$

```ts run
const a = power.onFunction(call.bare(constants.sin, "x"), 2);
const b = power(grouped(call.bare(constants.sin, "x")), 2);
({ equals: equals(a, b), identical: identical(a, b) });
```

Both are the square of sin x, so they're equal. They only differ in where the exponent was written, and in the parentheses around sin x.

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

Inverse functions are displayed as arcsin, arccos and arctan unless their style says otherwise.

### Inverse trig function written with −1

$$
\sin^{-1}(x)
$$

```ts run
call(withStyle(constants.arcsin, { notation: "inverse" }), "x");
```

This is still arcsin. Its style records that it was written as sin⁻¹, which only arcsin, arccos and arctan support.

### arcsin vs. sin⁻¹

$$
\arcsin \qquad \sin^{-1}
$$

```ts run
const a = constants.arcsin;
const b = withStyle(constants.arcsin, { notation: "inverse" });
({ equals: equals(a, b), identical: identical(a, b) });
```

These are the same function written in two ways, so they're equal but not identical.

### Logarithm

$$
\log(100)
$$

```ts run
call(constants.log, 100);
```

A log with no base is base 10.

### Logarithm with a base

$$
\log_2 8
$$

```ts run
call.bare(constants.log, 8, 2);
```

The base, 2, comes after the number you're taking the log of.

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

A lambda is a function without a name. The first argument lists its parameters, and the second is the value it returns.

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

Each case is a value followed by its condition. The first case whose condition is true gives the value, and if none is, there's no value.

### Piecewise function with an otherwise

$$
\begin{cases} \frac{1}{20} & \text{if } 20 \le x \le 40 \\ 0 & \text{otherwise} \end{cases}
$$

```ts run
piecewise([[fraction(1, 20), chain(20, "le", "x", "le", 40)]], 0);
```

The last argument is the value when no case applies. If you write out a condition for the last case instead, as with x ≥ 0 above, it's stored as an ordinary case.

### A value on part of the line

$$
\begin{cases} x^2 & \text{if } x > 0 \end{cases}
$$

```ts run
piecewise([[power("x", 2), gt("x", 0)]]);
```

With one case and nothing for “otherwise”, this has a value only where x > 0.

## Calculus

These functions write down calculus notation without working it out. To find the answer, use `differentiate`, `findLimit` or `integrate` from the compute package.

- `derivative` builds the derivative of an expression, in any notation: d/dx, dy/dx, primes or dots. `functionDerivative` builds f′, which is itself a function that you can call.
- `limit` builds a limit, from both sides or only one.
- `integral` builds an integral, with bounds or without.
- `summation` builds a sum in sigma notation, and `product` builds the same thing with ∏.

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

List the variable once for each time you differentiate, so x twice gives a second derivative.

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

Writing ∂ instead of d is only a matter of style, and doesn't change the meaning.

### Prime notation

$$
y''
$$

```ts run
withStyle(derivative("y", "x", "x"), { notation: "prime" });
```

The notation y″ doesn't show which variable it's for, so you have to say. Here it's x.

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

f′ is a function, and here it's called on x. This matters when the argument isn't just x: f′(2x) isn't the same as the derivative of f(2x).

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

The second argument of `functionDerivative` is how many times to differentiate. The style displays that number in parentheses instead of as four primes.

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

The last argument says which side to approach from. It can change the answer, so it's part of the limit's meaning and not its style.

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

Without bounds, the struct has no `bounds` field.

### Definite integral

$$
\int_0^1 x^2 \, dx
$$

```ts run
integral(power("x", 2), "x", 0, 1);
```

Pass the lower bound and then the upper one. An integral has either both or neither.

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

This is one integral inside another. The inner one is over x, and the outer one is over y.

### Sum in sigma notation

$$
\sum_{n=1}^5 n^2
$$

```ts run
summation(power("n", 2), "n", 1, 5);
```

The arguments are the term to add up, the variable that counts, and where it starts and ends. To write a sum out with + signs, use `add` instead.

### Sum to a variable

$$
\sum_{k=1}^n k
$$

```ts run
summation("k", "k", 1, "n");
```

The start and end can be any expression. Here the sum runs from 1 to n, whatever n is.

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

`product` takes the same arguments as `summation`. To write a product out with × signs, use `multiply` instead.

## Vectors, matrices, and tuples

These structs hold values in order. Use `vector` for a row or column vector, `matrix` for a grid of values, and `tuple` for a point such as (1, 2) or a list of answers.

Whether a vector is a row or a column is part of its meaning, because the two multiply differently. The kind of brackets around it is only style.

### Column vector

$$
\begin{bmatrix} 1 \\ 2 \\ 3 \end{bmatrix}
$$

```ts run
vector([1, 2, 3]);
```

A vector is a column unless you ask for a row.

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

This looks just like the point (x, y), but it's a vector. The two are different structs.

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

Pass the matrix as a list of rows.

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

The "e" here is a variable named e. Euler's number is `constants.e`.

### Point

$$
(1, 2)
$$

```ts run
tuple(1, 2);
```

A tuple is displayed in round brackets unless its style says otherwise.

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

Use this for a plain list, such as the answer to “list the solutions”. It's a tuple whose style says it has no brackets.

### A point in one more pair of brackets

$$
((1, 2))
$$

```ts run
grouped(tuple(1, 2));
```

A point already has brackets of its own. `grouped` records the extra pair around it.

## Context

The same math can mean different things. In one problem f(x) is a function call, and in another it's f times x. A context is an object that says what the names mean, such as which ones are functions and which values a variable can have.

You pass a context alongside the math, to the functions that need it. It's never stored in the struct, so one struct can be used with different contexts.

### A subscript as part of the name

$$
x_1 \text{ (unrelated to } x_2\text{)}
$$

```ts run
const context = {};
toDebugString(symbol("x", 1), context);
```

Without a context, x₁ is a variable of its own, unrelated to x₂. Compare the next example, which has the same struct and a different context.

### A subscript as an index

$$
x_1 = x[1]
$$

```ts run
const context = { indexed: ["x"] };
toDebugString(symbol("x", 1), context);
```

This context lists x under `indexed`, so x₁ means entry 1 of x.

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

This context says that x is a rational number, so x² = 2 has no solutions. The next example has the same struct and a different context.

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

Here x can be any real number, so the solutions of x² = 2 are x = ±√2.

### An operator the context doesn't define

$$
\operatorname{mod}(17, 5)
$$

```ts run
const context = {};
toDebugString(apply("mod", [17, 5]), context);
```

Bamboo has no built-in mod operator. Without a definition, `toDebugString` writes it like a function call.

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

This context defines mod, and its `debug` fields tell `toDebugString` to write mod between its two arguments. The struct itself hasn't changed.

### f as a function

$$
f(x)
$$

```ts run
const context = { functions: [{ name: "f", parenthesesRequired: true }] };
call("f", "x");
```

When text such as “f(x)” is parsed, the context decides which struct it becomes. This context says that f is a function, so it becomes a call…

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

…and this one says that f is a variable, so it becomes f times x, with the parentheses around x recorded.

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

You can define an operator for math that Bamboo doesn't include. Once the context defines `choose`, `apply` can use its name.

## Building and restyling

These helpers are for code that works with structs directly. `toNode` turns a JavaScript number, bigint or string into a struct, as the other functions here do with their arguments. `rationalParts` gets the numerator and denominator of an exact number, to calculate with. `withStyle` changes how something is written without changing its value.

### toNode with a decimal number

$$
0.75
$$

```ts run
toNode(0.75);
```

The number becomes the exact fraction 3/4, with no style.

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

Only the style changes. The digits, 0.5, are worked out from the value when it's displayed, so the two can't disagree.

### rationalParts

```ts run
rationalParts(fraction(6, 4));
```

Exact numbers are stored as strings, which you can't do arithmetic on. This gives you the numerator and denominator as bigints, already in lowest terms.

### rational from bigints

$$
-\frac{1}{3}
$$

```ts run
rational(2n, -6n);
```

After calculating with bigints, `rational` turns the result back into a struct. It reduces the fraction and moves any minus sign to the numerator.

## Equality

`equals` checks whether two structs say the same thing, ignoring how they were written, so 0.5 equals 1/2. `identical` also requires them to be written in the same way.

Neither one does any math. They compare structs piece by piece, so x + 1 and 1 + x aren't equal. To check whether two expressions always have the same value, you'd need to do algebra on them first.

### Unreduced fraction vs. reduced rational

$$
\frac{2}{4} \qquad \frac{1}{2}
$$

```ts run
const a = fraction(2, 4);
const b = rational(1, 2);
({ equals: equals(a, b), identical: identical(a, b) });
```

The value is the same, but only the first records that it was written as 2/4.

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

The terms are in a different order, so these are different structs, even though the sums always have the same value.

### A minus on a number

$$
-3 \qquad -3
$$

```ts run
const a = integer(-3);
const b = negate(3);
({ equals: equals(a, b), identical: identical(a, b) });
```

Negating 3 gives the number −3 itself, so both lines build the same struct. Negating a number that's already negative is kept as an operation, so that 3 − −3 keeps both of its signs.

### Subtraction vs. adding a negation

$$
x - y \qquad x + -y
$$

```ts run
const a = subtract("x", "y");
const b = add("x", withStyle(negate("y"), { afterPlus: true }));
({ equals: equals(a, b), identical: identical(a, b) });
```

Both are stored as x + (−y). The `afterPlus` style records that the second was written with both + and −.

### Division vs. fraction

$$
2 / 4 \qquad \frac{2}{4}
$$

```ts run
const a = divide(2, 4);
const b = fraction(2, 4);
({ equals: equals(a, b), identical: identical(a, b) });
```

The first is a division still to be carried out. The second is a single number, so they're different structs.

### Parentheses

$$
(x + 1) \qquad x + 1
$$

```ts run
const a = grouped(add("x", 1));
const b = add("x", 1);
({ equals: equals(a, b), identical: identical(a, b) });
```

Parentheses are part of the style, so these are equal but not identical.

### Parentheses vs. square brackets

$$
(x + 1) \qquad [x + 1]
$$

```ts run
const a = grouped(add("x", 1));
const b = grouped(add("x", 1), "square");
({ equals: equals(a, b), identical: identical(a, b) });
```

The kind of bracket is part of the style too.

### Flat vs. nested

$$
a + b + c \qquad a + b + c
$$

```ts run
const a = add("a", "b", "c");
const b = add(add("a", "b"), "c");
({ equals: equals(a, b), identical: identical(a, b) });
```

The first is one sum of three terms. The second is a sum inside another sum, so they aren't equal.

### Point vs. open interval

$$
(1, 2) \qquad (1, 2)
$$

```ts run
const a = tuple(1, 2);
const b = interval("(", 1, 2, ")");
({ equals: equals(a, b), identical: identical(a, b) });
```

These look the same on paper, but one is a point and the other is a range of numbers.

## Paths and traversal

A struct is a tree: an equation contains a sum, which contains a number. Each struct inside it is called a node. A path says where a node is, as a list of property names and indexes to follow from the top, such as `["operands", 0]` for the left side of an equation.

- To look around, `visit` goes through every node with its path, `children` lists the ones directly inside a node, and `nodeAt` gets the node at a path.
- To make a changed copy, `replaceAt` replaces the node at a path, and `mapNodes` runs a function on every node.
- To work with variables, `freeSymbols` lists the ones that need a value from outside. `substitute` puts a value in for one, and `substituteAll` for several at once.

Some variables get their values from the math around them, such as n in a sum over n. Those are called bound, and `freeSymbols` and `substitute` leave them alone.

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

The list starts with the whole equation, whose path is empty. Each node after it has the path that leads to it.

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

This path leads to the 1 in x + 1 = 5: the equation's first side, then that sum's second term.

### children

```ts run
children(interval("[", 0, "b", ")"));
```

This gives each node directly inside the interval, with the path to it. It doesn't look any deeper.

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

Calling the function gives x its value, so x isn't free. The value of y has to come from somewhere else.

### A set-builder binds its variables

$$
\{\, x \in A \mid x > a \,\}
$$

```ts run
freeSymbols(setBuilder("x", [["x", "A"]], [gt("x", "a")]));
```

The set-builder supplies the values of x. They're taken from A, so A itself is free, and so is a.

### A limit binds its variable in its body

$$
\lim_{x \to a} x^2
$$

```ts run
freeSymbols(limit(power("x", 2), "x", "a"));
```

The limit supplies the values of x, but the point that x approaches, a, has to come from outside.

### A derivative doesn't bind its variable

$$
\frac{d}{dx} (x^2 + c)
$$

```ts run
freeSymbols(derivative(add(power("x", 2), "c"), "x"));
```

The derivative is 2x, which still depends on x, so x is free.

### A definite integral binds its variable

$$
\int_0^a x t \, dx
$$

```ts run
freeSymbols(integral(multiply("x", "t"), "x", 0, "a"));
```

The integral is a²t/2, which doesn't depend on x. It does depend on the bound a, so a is free.

### An indefinite integral doesn't bind its variable

$$
\int x \, dx
$$

```ts run
freeSymbols(integral("x", "x"));
```

The integral is x²/2 + C, which still depends on x, so x is free.

### Same name, bound inside and free outside

$$
(x \mapsto x)(x)
$$

```ts run
freeSymbols(call(lambda(["x"], "x"), "x"));
```

The x inside the function is its parameter. The x it's called with is a separate variable that happens to share the name, and that one is free.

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

Your function gets each node and returns what to put in its place, or the same node to leave it alone. To put in a value for a variable, `substitute` is safer, as the next example shows.

### substitute respects binders

$$
x + (x \mapsto x^2) \quad\longrightarrow\quad 3 + (x \mapsto x^2)
$$

```ts run
const before = add("x", lambda(["x"], power("x", 2)));
({ before, after: substitute(before, "x", 3) });
```

Only the first x is replaced. The one in the function is its own parameter, which `mapNodes` would have replaced too.

### substitute renames to avoid capture

$$
\lim_{x \to 2} a x \quad\longrightarrow\quad \lim_{x_1 \to 2} x \, x_1
$$

```ts run
const before = limit(multiply("a", "x"), "x", 2);
({ before, after: substitute(before, "a", "x") });
```

The limit has an x of its own, which would get mixed up with the x you're putting in. `substitute` renames the limit's x to x₁ first, so the meaning doesn't change.

### substitute gives the shape builders do

$$
x - n \quad\longrightarrow\quad x - 2
$$

```ts run
const before = subtract("x", "n");
const after = substitute(before, "n", 2);
({ before, after, same: equals(after, subtract("x", 2)) });
```

The minus sign joins the 2 that replaces n, so the result is the same struct you'd get from `subtract("x", 2)`.

### substitute into a definite integral

$$
\int_0^b a x \, dx \quad\longrightarrow\quad \int_0^2 a x \, dx
$$

```ts run
const before = integral(multiply("a", "x"), "x", 0, "b");
({ before, after: substitute(before, "b", 2) });
```

The bound b needs a value from outside, so it's replaced. The x inside gets its values from the integral, so substituting for x would leave it alone.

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

All of the replacements happen at the same time, so x and y can trade places. Substituting for one and then the other would give x + x.

## Reported by validate

You can build math that doesn't make sense, such as a matrix whose rows have different lengths, without getting an error. `validate` checks a struct and lists the problems it finds, each with a path to where it is. If you use a context, pass it as the second argument.

Use it on structs you build in code. Math that came from the parser doesn't have these problems.

### Zero denominator

$$
\frac{1}{0}
$$

```ts run
fraction(1, 0);
```

No number has a denominator of 0, so `fraction` builds the division 1 / 0 instead. `validate` finds nothing wrong with that: the division is put together correctly, and it just has no value, which is for the compute package to report.

### Ragged matrix

```ts run
validate(matrix([[1, 2], [3]]));
```

The two rows have different lengths.

### Unfinished chain

```ts run
validate(chain(1, "lt"));
```

There's nothing after the < sign.

### A derivative with no variable

```ts run
validate(derivative(power("x", 2)));
```

### A function's derivative of order 0

```ts run
validate(functionDerivative("f", 0));
```

You can differentiate once or more, so the number of times has to be a positive whole number.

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

A power takes a base and an exponent, but this has three arguments.

### Unknown operator

$$
\operatorname{frobnicate}(x)
$$

```ts run
validate(apply("frobnicate", ["x"]));
```

Bamboo has no operator with this name. If a context defines it and you pass that context to `validate`, there's no problem.

### A decimal that never ends

$$
\frac{1}{3} \text{ as a decimal}
$$

```ts run
validate(withStyle(rational(1, 3), { notation: "decimal" }));
```

The style asks for 1/3 as a decimal, which would go on forever. It's displayed as a fraction instead.

### Too few decimal places

$$
0.2?
$$

```ts run
validate(withStyle(rational(1, 4), { notation: "decimal", places: 1 }));
```

The value is 1/4, which needs two decimal places, but the style asks for one.

### Interval with its ends crossed

$$
[5, 1]
$$

```ts run
validate(interval("[", 5, 1, "]"));
```

The lower end, 5, is greater than the upper end, 1.

### Exponent on a function that isn't one

$$
x^2
$$

```ts run
validate(withStyle(power("x", 2), { onFunction: true }));
```

This style is for writing sin²x, and x isn't a function call. `power.onFunction` doesn't accept x, but `withStyle` can put the style on any power, and it's ignored when the power is displayed.

### ∅ with elements

$$
\{1\}
$$

```ts run
validate(withStyle(finiteSet(1), { emptySymbol: true }));
```

The style asks for the empty set symbol, but the set has an element in it.

### A problem deep in a tree

$$
1 + 2^{x \cdot ?}
$$

```ts run
validate(add(1, power(2, apply("multiply", ["x"]))));
```

A product needs at least two factors, and this one has only one. The path in the result shows where to find it.

## Rejected by builders

A few mistakes throw an error right away, because there's no struct that could stand for them: text that isn't a number, for example, or a number that JavaScript has already rounded. `substitute` also throws when putting in a value would change what the math means.

You won't see these errors for math that someone types, because the parser only builds structs from math it has understood.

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

JavaScript can't store every whole number this large exactly, so it may already be rounded. Pass a string or a bigint instead.

### Infinity as a number

```ts run throws
add(1, Infinity);
```

Use `constants.infinity` instead.

### Substituting before differentiating

$$
\frac{d}{dx} x^2 \text{ at } x = 3
$$

```ts run throws
substitute(derivative(power("x", 2), "x"), "x", 3);
```

The derivative of x² at 3 is 6. Putting 3 in first would ask for the derivative of 9, so differentiate before you substitute.

### Substituting into an indefinite integral

$$
\int x \, dx \text{ at } x = 3
$$

```ts run throws
substitute(integral("x", "x"), "x", 3);
```

Putting 3 in first would give ∫ 3 d3, which means nothing. Integrate first, and then substitute, to get 9/2 + C.

## Accepted without checks

These structs may not make sense, but nothing stops you from building them, and `validate` doesn't report them either. They're listed here so you know what isn't checked.

### Style for a different operator

$$
a + b
$$

```ts run
apply("add", ["a", "b"], { sign: "dot", notation: "obelus" });
```

This gives a sum the styles for multiplication and division. TypeScript reports the mistake, but nothing checks it when the code runs.

### Calling a number

$$
3(x)
$$

```ts run
call(3, "x");
```

This calls 3 as if it were a function. For 3 times x, use `multiply.implicit(3, grouped("x"))`.

## Not yet representable

Structs can't represent everything in school math yet. This page lists the common gaps. For some of them, you can define an operator of your own in a [context](/reference/structs/examples/context), and the notes say where that would work.

### Sums over a set or a condition

$$
\sum_{x \in S} x \qquad \sum_{d \mid n} d
$$

Structs has no way to represent this yet.

`summation` and `product` only count up by one, from a lower bound to an upper one.

### Set membership and subsets

$$
x \in A \qquad A \subseteq B
$$

Structs has no way to represent this yet.

Relations only cover =, ≠, <, ≤, > and ≥.

### Approximately equal

$$
\pi \approx 3.14
$$

Structs has no way to represent this yet.

There's no ≈ among the relations. `approximate` marks a number as rounded, but doesn't compare two values.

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

`power("f", -1)` would mean 1/f. You could define composition as an operator in a context. sin⁻¹, cos⁻¹ and tan⁻¹ are styles of arcsin, arccos and arctan (see [Functions](/reference/structs/examples/functions)), but there's no arcsec, arccsc or arccot.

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

You can store the value, 1/3, but no style records that it was written with repeating digits.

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

You can define these as operators of your own in a [context](/reference/structs/examples/context).

### Matrix operations

$$
A^{T} \qquad \det A \qquad A^{-1}
$$

Structs has no way to represent this yet.

You can define the transpose and the determinant as operators of your own in a [context](/reference/structs/examples/context).

### Cross product

$$
\vec{u} \times \vec{v}
$$

Structs has no way to represent this yet.

`multiply.times("u", "v")` is displayed with the same ×, but it's ordinary multiplication, where the order doesn't matter. In a cross product it does, so define an operator of your own in a [context](/reference/structs/examples/context).

### Sequences and ellipses

$$
\{1, 2, 3, \ldots\} \qquad a_1, a_2, \ldots, a_n
$$

Structs has no way to represent this yet.
