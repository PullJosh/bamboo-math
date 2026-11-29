// Which Scenarios the screen reader suite runs, and what it presses and
// expects to hear in each (the automated testing strategy, #79).

import {
  defaults,
  resolvePlugins,
  type Platform,
  type Preferences,
  type Selection,
} from "../src/index.js";
import { type KeyPress } from "../src/key-press.js";
import { type Strand } from "@math-libraries/strands";
import { checkKnownBeadTypes } from "../src/strand-helpers.js";
import {
  expectedOn,
  keyPressOn,
  type EditingScenario,
  type ExpectedAnnouncement,
  type Scenario,
} from "../src/fixtures/index.js";

/** The plugins the screen reader page builds its input from. */
export const screenReaderPlugins = [defaults()];

const { beadTypes } = resolvePlugins(screenReaderPlugins);

/** The platform a screen reader runs on: NVDA on Windows, VoiceOver on a Mac. */
export type ScreenReaderPlatform = "windows" | "mac";

/** A key press in a run, and what it should say, if checked. */
export interface ScreenReaderStep {
  press: KeyPress;
  /** At the default verbosity. Left out when the step isn't checked. */
  announcement?: string;
}

/** One marked Scenario, as the suite runs it on one screen reader. */
export interface ScreenReaderRun {
  /** The Scenario's id. */
  id: string;
  /** The platform the input is told it's on. */
  platform: Platform;
  root: Strand;
  start: Selection;
  preferences?: Partial<Preferences>;
  /** What focusing the input should say, at the default verbosity, if checked. */
  focus?: string;
  steps: ScreenReaderStep[];
}

/** What an expected announcement says at the default verbosity, if anything. */
function verbose(expected: ExpectedAnnouncement | undefined) {
  if (expected === undefined || expected === null) return undefined;
  return typeof expected === "string" ? expected : expected.verbose;
}

function step(press: KeyPress, expected: ExpectedAnnouncement | undefined) {
  const announcement = verbose(expected);
  return announcement === undefined ? { press } : { press, announcement };
}

/**
 * Throws unless the suite can run the Scenario: the screen reader page draws
 * only the bead types its plugins bring, and presses only keys, so a clipboard step
 * would need a clipboard event the suite doesn't send.
 */
function checkRunnable(scenario: Scenario | EditingScenario): void {
  try {
    checkKnownBeadTypes(scenario.root, beadTypes);
  } catch (error) {
    throw new Error(
      `"${scenario.id}" is marked for screen readers but uses a bead type that isn't built in.`,
      { cause: error },
    );
  }
  if (
    scenario.steps.some(
      (scenarioStep) => "press" in scenarioStep && scenarioStep.press.clipboard,
    )
  ) {
    throw new Error(
      `"${scenario.id}" is marked for screen readers but has a clipboard step.`,
    );
  }
}

/** What a run starts from, taken from its Scenario. */
function start(
  scenario: Scenario | EditingScenario,
  platform: Platform,
): Omit<ScreenReaderRun, "steps"> {
  checkRunnable(scenario);
  const focus = verbose(scenario.focus);
  return {
    id: scenario.id,
    platform,
    root: scenario.root,
    start: scenario.start,
    ...(scenario.preferences && { preferences: scenario.preferences }),
    ...(focus !== undefined && { focus }),
  };
}

/**
 * The runs for the Scenarios marked `screenReader: true`, movement first,
 * on one screen reader's platform. An editing Scenario pinned to another
 * platform is left out.
 */
export function screenReaderRuns(
  fixtures: { scenarios: Scenario[]; editingScenarios: EditingScenario[] },
  platform: ScreenReaderPlatform,
): ScreenReaderRun[] {
  const movement = fixtures.scenarios
    .filter((scenario) => scenario.screenReader)
    .map((scenario) => ({
      ...start(scenario, platform),
      steps: scenario.steps.map(({ key, shift, announcement }) =>
        step({ key, code: key, ...(shift && { shift }) }, announcement),
      ),
    }));
  const editing = fixtures.editingScenarios
    .filter(
      (scenario) =>
        scenario.screenReader && (scenario.platform ?? platform) === platform,
    )
    .map((scenario) => ({
      ...start(scenario, platform),
      steps: scenario.steps.map(({ press, announcement }) =>
        step(
          keyPressOn(press, platform),
          announcement && expectedOn(announcement, platform),
        ),
      ),
    }));
  return [...movement, ...editing];
}
