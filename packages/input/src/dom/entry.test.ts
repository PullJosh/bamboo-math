import { expect, test } from "vitest";
import * as dom from "./index.js";

// Issue #222 decided which names `/dom` keeps: 10 in all, 4 values and the 6
// types below. Types are checked with `@ts-expect-error`, since only values
// exist at run time.
test("the /dom entry exports exactly the values it keeps", () => {
  expect(Object.keys(dom).sort()).toEqual(
    [
      "createInput",
      "helpScreen",
      "helpSections",
      "localStoragePreferenceStore",
    ].sort(),
  );
});

// Each type `/dom` keeps; every line must resolve.
export type Kept = [
  dom.EditInfo,
  dom.HeldTransaction,
  dom.HelpItem,
  dom.HelpSection,
  dom.Input,
  dom.InputEventMap,
];

// Each line names a type that went private; it must not resolve.
export type Private = [
  // @ts-expect-error CreateInputOptions is private: it's createInput's parameter.
  dom.CreateInputOptions,
  // @ts-expect-error ShowHelpOptions is private: it's helpScreen's parameter.
  dom.ShowHelpOptions,
];
