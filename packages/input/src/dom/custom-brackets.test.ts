import { afterEach, expect, test } from "vitest";
import { createInput } from "./index.js";
import { defaults, renderStatic } from "../index.js";
import {
  bead,
  chars,
  defaultGrammar,
  defineGrammarPiece,
  definePairParselet,
  fraction,
  type Strand,
} from "@bamboo-math/strands";
import { apply } from "@bamboo-math/structs";
import "./defaults.css";

// Brackets from outside the library, `⌊x⌋`, made with only what the packages
// export, are treated as the built-in ones are: they grow, in the input and
// in static math, and have a depth and a caret match (ADR 0041).

const floors = defineGrammarPiece("test/floors", () => ({
  parselets: [
    definePairParselet({
      open: "⌊",
      close: "⌋",
      build: (inner) => apply("floor", [inner]),
    }),
  ],
}));
const options = {
  grammar: [defaultGrammar(), floors()],
  plugins: [defaults({ bracketDepth: true })],
};

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** `(⌊½⌋)`, with nothing in the denominator unless it's given. */
const floorOfHalf = (denominator: string): Strand => [
  ...chars("(⌊"),
  bead(
    fraction,
    {},
    { numerator: chars("1"), denominator: chars(denominator) },
  ),
  ...chars("⌋)"),
];

const grown = (element: Element) =>
  [...element.querySelectorAll(".bamboo-brackets > [data-bead]")].map((b) => [
    b.querySelector(".bamboo-mark")!.textContent,
    b.getAttribute("data-bamboo-depth"),
  ]);

test.each([
  ["2", "a finished fraction"],
  ["", "an unfinished one"],
])("a floor grows around 1/%s, %s", (denominator) => {
  const element = document.createElement("span");
  document.body.append(element);
  const value = floorOfHalf(denominator);
  const input = createInput(element, { value, ...options });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  const want = [
    ["(", "1"],
    ["⌊", "2"],
    ["⌋", "2"],
    [")", "1"],
  ];
  expect(grown(element)).toEqual(want);
  const box = (query: string) =>
    element.querySelector(query)!.getBoundingClientRect().height;
  expect(box('.bamboo-mark[data-char="⌊"]')).toBeGreaterThan(
    box('[data-bead="fraction"]') * 0.8,
  );

  input.focus();
  input.act((tx) =>
    tx.select({ anchor: { path: [], gap: 4 }, head: { path: [], gap: 4 } }),
  );
  expect(
    [...element.querySelectorAll("[data-bamboo-caret-match=pair]")].map((b) =>
      b.querySelector(".bamboo-mark")!.getAttribute("data-char"),
    ),
  ).toEqual(["⌊", "⌋"]);

  const page = document.createElement("div");
  page.innerHTML = renderStatic(value, options);
  expect(grown(page).map(([char]) => char)).toEqual(want.map(([c]) => c));
});
