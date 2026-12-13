// Runs every `ts run` block in every package's examples.md, so an example a
// package no longer accepts fails the tests, not only the docs build.
//
//   node --test scripts/reference/examples.test.ts

import assert from "node:assert/strict";
import { test } from "node:test";

import { findExamples, parseExamples, runBlock, scopeFor } from "./examples.ts";
import { findPackages } from "./packages.ts";

for (const pkg of findPackages()) {
  const examples = findExamples(pkg);
  if (!examples) continue;
  const scope = await scopeFor(pkg);
  for (const block of parseExamples(examples.source).blocks) {
    test(`${pkg.name}: ${block.heading} (examples.md:${block.line})`, () => {
      const outcome = runBlock(block, scope);
      if (block.throws) assert.equal(outcome.ok, false, "expected a throw");
      else if (!outcome.ok) throw outcome.error;
    });
  }
}
