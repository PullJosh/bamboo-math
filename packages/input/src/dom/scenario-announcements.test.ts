import { afterEach, describe, expect, test } from "vitest";
import {
  createState,
  defaultBeadTypes,
  defaultKeyHandlers,
  defaultShorthands,
  defineInputConfig,
  memoryPreferenceStore,
  preferenceValues,
  type KeyPress,
  type Platform,
  type PreferenceName,
  type PreferenceOptions,
  type Preferences,
  type Selection,
  type Strand,
} from "../index.js";
import {
  editingScenarios,
  fixtureReading,
  keyPressOn,
  scenarios,
  expectedOn,
  type ExpectedAnnouncement,
} from "../fixtures/index.js";
import { checkKnownBeadTypes } from "../known-bead-types.js";
import { createInput, defaultRenderers } from "./index.js";
import { recordAnnouncements } from "./live-region.test-helper.js";
import "./base.css";

// The Scenarios' expected announcements, delivered: each step is pressed on a
// mounted input, and what its live region says is checked at the default
// verbosity. The wording itself is checked at every verbosity, headless, in
// `scenarios.test.ts`. Scenarios with the fixtures' custom bead types are
// left out, since they have no bead renderers here.

const config = defineInputConfig({
  beadTypes: defaultBeadTypes,
  keyHandlers: defaultKeyHandlers,
  shorthands: defaultShorthands,
});

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Whether the strand holds only built-in bead types. */
function builtIn(root: Strand): boolean {
  try {
    checkKnownBeadTypes(root, defaultBeadTypes);
    return true;
  } catch {
    return false;
  }
}

/** What an expected announcement says at the default verbosity. */
function verbose(expected: ExpectedAnnouncement): string[] {
  if (expected === null) return [];
  return [typeof expected === "string" ? expected : expected.verbose];
}

/** In-memory stores holding the preferences, each left out its default. */
function storesFor(preferences: Partial<Preferences> = {}): PreferenceOptions {
  const options: Record<string, object> = {};
  for (const name of Object.keys(preferenceValues) as PreferenceName[]) {
    options[name] = { store: memoryPreferenceStore(preferences[name]) };
  }
  return options as PreferenceOptions;
}

interface Step {
  press: KeyPress;
  /** What the step says, `null` for nothing, or unchecked. */
  announcement?: ExpectedAnnouncement | null;
}

/**
 * Mounts an input as the scenario starts, focused, then presses each step's
 * keys on its textarea and checks what the live region says after each
 * step with an expected announcement.
 */
async function checkDelivery(
  scenario: {
    root: Strand;
    start: Selection;
    preferences?: Partial<Preferences>;
    focus?: ExpectedAnnouncement;
  },
  platform: Platform,
  steps: Step[],
): Promise<void> {
  const element = document.createElement("span");
  document.body.append(element);
  const input = createInput(element, {
    config,
    renderers: defaultRenderers,
    ...fixtureReading,
    platform,
    preferenceOptions: storesFor(scenario.preferences),
    state: { ...createState(scenario.root), selection: scenario.start },
  });
  cleanups.push(() => {
    input.destroy();
    element.remove();
  });
  const recorder = recordAnnouncements(element);
  input.focus();
  // The whole expression, said on focus.
  const onFocus = await recorder.said();
  if (scenario.focus !== undefined) {
    expect(onFocus, "focus").toEqual(verbose(scenario.focus));
  }
  let heard = onFocus.length;
  const textarea = element.querySelector("textarea")!;
  for (const [i, { press, announcement }] of steps.entries()) {
    textarea.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: press.key,
        code: press.code,
        shiftKey: press.shift,
        ctrlKey: press.ctrl,
        altKey: press.alt,
        metaKey: press.meta,
        cancelable: true,
      }),
    );
    const said = await recorder.said();
    const fresh = said.slice(heard);
    heard = said.length;
    if (announcement !== undefined) {
      expect(fresh, `step ${i + 1}, ${press.key}`).toEqual(
        verbose(announcement),
      );
    }
  }
}

const announced = (scenario: {
  focus?: unknown;
  steps: { announcement?: unknown }[];
}) =>
  scenario.focus !== undefined ||
  scenario.steps.some((step) => step.announcement !== undefined);

describe("movement scenarios", () => {
  const chosen = scenarios.filter(
    (scenario) => builtIn(scenario.root) && announced(scenario),
  );
  test.each(chosen.map((scenario) => [scenario.id, scenario] as const))(
    "%s",
    async (_, scenario) => {
      const steps = scenario.steps.map(({ key, shift, announcement }) => ({
        press: { key, code: key, shift },
        announcement,
      }));
      await checkDelivery(scenario, "other", steps);
    },
  );
});

describe("editing scenarios", () => {
  const chosen = editingScenarios.filter(
    (scenario) =>
      builtIn(scenario.root) &&
      announced(scenario) &&
      // Clipboard presses need a clipboard event, not a keydown.
      scenario.steps.every((step) => !step.press.clipboard),
  );
  const runs = chosen.flatMap((scenario) =>
    (scenario.platform
      ? [scenario.platform]
      : (["mac", "windows"] as const)
    ).map(
      (platform) =>
        [`${scenario.id}, on ${platform}`, scenario, platform] as const,
    ),
  );
  test.each(runs)("%s", async (_, scenario, platform) => {
    const steps = scenario.steps.map(({ press, announcement }) => ({
      press: keyPressOn(press, platform),
      announcement:
        announcement === undefined
          ? undefined
          : expectedOn(announcement, platform),
    }));
    await checkDelivery(scenario, platform, steps);
  });
});
