import {
  createState,
  handleKeyPress,
  type InputState,
} from "@math-libraries/input";
import type { KeyPress } from "./input-source.js";
import type { Input } from "@math-libraries/input/dom";
import { config } from "./plugins.js";
import { platform } from "./keys.js";
import { scenarios, type ReviewScenario as Scenario } from "./scenarios.js";
import { tick } from "svelte";
import { commentsOf, saved, statusOf, type Mark } from "./store.svelte.js";

// The scenario being reviewed, how following it is going, and moving
// between scenarios.

export function currentScenario(): Scenario {
  return scenarios.find((s) => s.id === saved.scenarioId) ?? scenarios[0];
}

export function currentIndex(): number {
  return scenarios.indexOf(currentScenario());
}

function startOf(scenario: Scenario): InputState {
  return { ...createState(scenario.root), selection: scenario.start };
}

/** The platform and preferences the current scenario runs with. */
function contextOf() {
  const scenario = currentScenario();
  return {
    platform: scenario.platform ?? platform,
    preferences: scenario.preferences,
  };
}

/** Following the current scenario: the state and how each press went. */
class Run {
  state: InputState = $state.raw(startOf(currentScenario()));
  /** The index of the next step to press. */
  step = $state(0);
  /** For each step pressed, the state it actually led to. */
  actual: InputState[] = $state.raw([]);
  /** Why the last key press was ignored, if it was. */
  hint = $state("");
  /** The input showing the state, once it's mounted. */
  input: Input | undefined = $state.raw();

  reset(): void {
    this.state = startOf(currentScenario());
    this.step = 0;
    this.actual = [];
    this.hint = "";
  }

  /** Whether the input would take a key press in the current state. */
  handles(keyPress: KeyPress): boolean {
    return (
      handleKeyPress(this.state, keyPress, config, contextOf()) !== undefined
    );
  }

  press(keyPress: KeyPress): void {
    this.state =
      handleKeyPress(this.state, keyPress, config, contextOf())?.state ??
      this.state;
    this.actual = [...this.actual, this.state];
    this.step++;
    this.hint = "";
  }
}

export const run = new Run();

export function goTo(index: number): void {
  const n = scenarios.length;
  saved.scenarioId = scenarios[((index % n) + n) % n].id;
  run.reset();
}

/** Whether the scenario list's filters let a scenario through. */
export function matchesFilter(scenario: Scenario): boolean {
  const { statuses, comments } = saved.filter;
  return (
    (statuses.length === 0 ||
      statuses.includes(statusOf(saved, scenario.id))) &&
    (!comments || commentsOf(saved, scenario.id).length > 0)
  );
}

/**
 * The index of the nearest scenario in direction `dir` from the current one
 * that passes `test`, wrapping around, or null if no other one does.
 */
function nearest(dir: 1 | -1, test: (s: Scenario) => boolean): number | null {
  const n = scenarios.length;
  const start = currentIndex();
  for (let i = 1; i < n; i++) {
    const index = (((start + dir * i) % n) + n) % n;
    if (test(scenarios[index])) return index;
  }
  return null;
}

/** Moves to the previous or next scenario the list shows. */
export function step(dir: 1 | -1): void {
  const index = nearest(dir, matchesFilter);
  if (index !== null) goTo(index);
}

export async function mark(value: Mark): Promise<void> {
  const scenario = currentScenario();
  if (saved.marks[scenario.id] === value) {
    delete saved.marks[scenario.id];
    return;
  }
  saved.marks[scenario.id] = value;
  if (value === "good") {
    // On to the next one still to review, or else the next one listed.
    const next =
      nearest(1, (s) => matchesFilter(s) && !saved.marks[s.id]) ??
      nearest(1, matchesFilter);
    if (next !== null) goTo(next);
    return;
  }
  // Say why: focus the comment box of the step in question.
  const stepIndex = Math.min(run.step, scenario.steps.length - 1);
  await tick();
  document
    .querySelector<HTMLTextAreaElement>(`textarea[data-step="${stepIndex}"]`)
    ?.focus();
}

export function setComment(id: string, stepIndex: number, text: string): void {
  (saved.comments[id] ??= {})[stepIndex] = text;
  if (text === "") delete saved.comments[id][stepIndex];
}
