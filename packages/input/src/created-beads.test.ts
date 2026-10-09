import { describe, expect, test } from "vitest";
import {
  bead,
  char,
  createState,
  defaultBeadTypes,
  defineKeyHandler,
  fraction,
  handleKeyPress,
  insert,
  radical,
  type BeadType,
  type InputConfig,
  type InputState,
  type KeyHandler,
} from "./index.js";
import { chars } from "./fixtures/index.js";

// After every edit, `handleKeyPress` checks that each bead the edit created
// has a bead type its key handler declared.

function configWith(keyHandler: KeyHandler): InputConfig {
  return {
    beadTypes: defaultBeadTypes,
    keyHandlers: [keyHandler],
    shorthands: [],
  };
}

/** A key handler for `!` that replaces the contents with `make(root)`. */
function replacing(
  beadTypes: BeadType[],
  make: (state: InputState) => InputState,
): KeyHandler {
  return defineKeyHandler({
    name: "replacing",
    keys: "!",
    beadTypes,
    handle: (_press, state) => make(state),
  });
}

const ab = createState(chars("ab"));
const bang = { key: "!", shift: true };

describe("bead types a key handler creates", () => {
  test("creating a bead of a type the key handler didn't declare throws", () => {
    const handler = replacing([char], (state) =>
      insert(state, [bead(fraction)], { beadTypes: defaultBeadTypes }),
    );
    expect(() => handleKeyPress(ab, bang, configWith(handler))).toThrow(
      /"replacing".*"fraction"/,
    );
  });

  test("a bead created inside another created bead must be declared too", () => {
    const handler = replacing([radical], (state) =>
      insert(state, [bead(radical, {}, { radicand: chars("x") })], {
        beadTypes: defaultBeadTypes,
      }),
    );
    expect(() => handleKeyPress(ab, bang, configWith(handler))).toThrow(
      /"replacing".*"char"/,
    );
  });

  test("creating only declared bead types is fine", () => {
    const handler = replacing([radical, char], (state) =>
      insert(state, [bead(radical, {}, { radicand: chars("x") })], {
        beadTypes: defaultBeadTypes,
      }),
    );
    expect(handleKeyPress(ab, bang, configWith(handler))?.root).toEqual([
      bead(radical, {}, { radicand: chars("x") }),
      ...chars("ab"),
    ]);
  });

  test("moving existing beads into a new bead creates only the new bead", () => {
    const handler = replacing([fraction], (state) => ({
      ...state,
      root: [bead(fraction, {}, { numerator: state.root })],
    }));
    expect(handleKeyPress(ab, bang, configWith(handler))?.root).toEqual([
      bead(fraction, {}, { numerator: chars("ab") }),
    ]);
  });

  test("rearranging and deleting existing beads creates nothing", () => {
    const handler = replacing([], (state) => ({
      ...state,
      root: [state.root[1]],
    }));
    expect(handleKeyPress(ab, bang, configWith(handler))?.root).toEqual(
      chars("b"),
    );
  });
});
