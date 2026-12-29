---
"@bamboo-math/strands": minor
"@bamboo-math/input": minor
---

Bead types no longer say how they're written as text. `serialize` is gone from `defineBeadType`, `defineBead` and overrides, and `serializeLatex`, `serializePlainText` and `BeadSerializers` are gone from `@bamboo-math/strands`. Format pieces take their place, and can also read the bead back.

Before:

```ts
const overline = defineBead({
  name: "overline",
  layout: row(slot("body")),
  serialize: {
    plainText: (_, write) => ({
      text: `bar(${write({ slot: "body" }).text})`,
      closed: true,
    }),
    latex: (_, write) => `\\overline{${write({ slot: "body" })}}`,
  },
  // ...
});
const overlines = definePlugin("overlines", () => ({ beads: [overline] }));

serializeLatex(strand, beadTypes);
```

After:

```ts
const overline = defineBead({
  name: "overline",
  layout: row(slot("body")),
  // ...
});
const overlineLatex = defineLatexPiece("overline", () => ({
  writers: { overline: (_, write) => ["\\overline{", write("body"), "}"] },
}));
const overlinePlainText = definePlainTextPiece("overline", () => ({
  writers: {
    overline: (_, write) => ({
      text: `bar(${write("body").text})`,
      closed: true,
    }),
  },
}));
const overlines = definePlugin("overlines", () => ({
  beads: [overline],
  formatPieces: [overlineLatex(), overlinePlainText()],
}));

latex([defaultLatex(), overlineLatex()]).write(strand).result;
```

An input without a piece for a bead type still works: the bead is copied as its contents, and a warning says what's missing.
