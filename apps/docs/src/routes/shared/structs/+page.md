# Structs

## Symbols & Values

### Symbol

```ts
sym("x");
```

```ts
{ kind: "sym", name: "x" }
```

### Decimal

```
dec(1)
```

```ts
{ kind: "dec", value: "1" }
```

## Operators

### Add

**Addition Operator:**

- Arity: 2
- Commutative: True
- Associative: True

```ts
add(dec(1), dec(2));
```

```ts
{
  kind: "operator",
  name: "add",
  left: { kind: "dec", value: "1" },
  right: { kind: "dec", value: "2" }
}
```

### Subtract

**Subtraction Operator:**

- Arity: 2
- Commutative: False
- Associative: False

```ts
subtract(sym("x"), dec(10));
```

```ts
{
  kind: "operator",
  name: "subtract",
  left: { kind: "sym", name: "x" },
  right: { kind: "dec", value: "10" }
}
```
