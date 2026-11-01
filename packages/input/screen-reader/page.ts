// The page the screen reader suite loads: one input, mounted as a marked
// Scenario starts, named by `?scenario=<id>&platform=<windows|mac>`. Without
// a scenario it lists the runs, to try one by hand.

import {
  defaultBeadTypes,
  defaultKeyHandlers,
  defaultShorthands,
  createState,
  defineInputConfig,
  memoryPreferenceStore,
  preferenceValues,
  type PreferenceName,
  type PreferenceOptions,
  type Preferences,
} from "../src/index.js";
import { createInput, defaultRenderers } from "../src/dom/index.js";
import {
  editingScenarios,
  fixtureReading,
  scenarios,
} from "../src/fixtures/index.js";
import { screenReaderRuns, type ScreenReaderPlatform } from "./runs.js";
import "../src/dom/base.css";
import "../src/dom/renderers.css";

/** In-memory stores holding the preferences, each left out its default. */
function storesFor(preferences: Partial<Preferences> = {}): PreferenceOptions {
  const options: Record<string, object> = {};
  for (const name of Object.keys(preferenceValues) as PreferenceName[]) {
    options[name] = { store: memoryPreferenceStore(preferences[name]) };
  }
  return options as PreferenceOptions;
}

const params = new URLSearchParams(location.search);
const platform: ScreenReaderPlatform =
  params.get("platform") === "windows" ? "windows" : "mac";
const runs = screenReaderRuns({ scenarios, editingScenarios }, platform);
const id = params.get("scenario");
const mount = document.getElementById("mount")!;

if (id === null) {
  const list = document.createElement("ul");
  for (const run of runs) {
    const link = document.createElement("a");
    link.href = `?${new URLSearchParams({ platform, scenario: run.id })}`;
    link.textContent = run.id;
    const item = document.createElement("li");
    item.append(link);
    list.append(item);
  }
  mount.replaceWith(list);
} else {
  const run = runs.find((candidate) => candidate.id === id);
  if (!run) throw new Error(`No marked Scenario "${id}" on ${platform}.`);
  document.title = run.id;
  createInput(mount, {
    config: defineInputConfig({
      beadTypes: defaultBeadTypes,
      keyHandlers: defaultKeyHandlers,
      shorthands: defaultShorthands,
    }),
    renderers: defaultRenderers,
    ...fixtureReading,
    label: "Answer",
    platform: run.platform,
    preferenceOptions: storesFor(run.preferences),
    state: { ...createState(run.root), selection: run.start },
  });
}
