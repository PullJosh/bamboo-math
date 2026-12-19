import { afterEach, expect, test } from "vitest";
import { bead, fraction, type Strand } from "@bamboo-math/strands";
import { readStrand } from "../index.js";
import { chars } from "../fixtures/index.js";
import { createInput } from "./index.js";

// readStrand (#245) reads a strand as an input reads its contents when it
// takes focus.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

test.each<{ name: string; strand: Strand }>([
  { name: "an empty strand", strand: [] },
  { name: "a function name", strand: chars("sinx+1") },
  {
    name: "a fraction",
    strand: [
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("x") }),
    ],
  },
])("reads $name as the input does on focus", async ({ strand }) => {
  const element = document.createElement("span");
  document.body.append(element);
  const heard: string[] = [];
  const input = createInput(element, {
    value: strand,
    announce: (message) => heard.push(message),
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  heard.length = 0;
  input.focus();
  await expect.poll(() => heard.at(-1)).toBe(readStrand(strand));
});
