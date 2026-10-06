import {
  moveSelection,
  rangeOf,
  sameRange,
  type InputOptions,
  type KeyPress,
  type MoveKey,
  type Selection,
} from "@math-libraries/input";
import {
  beadTypes,
  caret,
  examples,
  scenarios,
  type Scenario,
} from "@math-libraries/input/fixtures";
import {
  formatRange,
  formatSelection,
  formatStep,
  renderInput,
  sameSelection,
} from "./render.js";
import {
  commentCount,
  commentsOf,
  exportReport,
  keyName,
  load,
  save,
  type Saved,
} from "./store.js";
import "./style.css";

const moveKeys = new Set<string>([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
]);

const keyGlyphs: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Home: "Home",
  End: "End",
};

const saved: Saved = load();
const sidebar = document.querySelector<HTMLElement>("#sidebar")!;
const main = document.querySelector<HTMLElement>("#main")!;
const exportPanel = document.querySelector<HTMLElement>("#export")!;

/** The scenario being followed: the selection and how each press went. */
interface Run {
  selection: Selection;
  /** The index of the next step to press. */
  step: number;
  /** For each step pressed, the selection it actually led to. */
  actual: Selection[];
}

let run: Run;
let playSelection: Selection = caret(0);
let hint = "";

function persist(): void {
  save(saved);
  renderProgress();
  if (!exportPanel.hidden) refreshExport();
}

// --- Scenarios -------------------------------------------------------------

function currentScenario(): Scenario {
  return scenarios.find((s) => s.id === saved.scenarioId) ?? scenarios[0];
}

function currentIndex(): number {
  return scenarios.indexOf(currentScenario());
}

function resetRun(): void {
  run = { selection: currentScenario().start, step: 0, actual: [] };
  hint = "";
}

function goTo(index: number): void {
  const n = scenarios.length;
  saved.scenarioId = scenarios[((index % n) + n) % n].id;
  persist();
  resetRun();
  render();
}

/** The next scenario after the current one with no mark, wrapping around. */
function nextUnreviewed(): number | null {
  const start = currentIndex();
  for (let i = 1; i <= scenarios.length; i++) {
    const index = (start + i) % scenarios.length;
    if (!saved.marks[scenarios[index].id]) return index;
  }
  return null;
}

function press(keyPress: KeyPress): void {
  const scenario = currentScenario();
  const { selection } = moveSelection(
    { root: scenario.root, selection: run.selection },
    keyPress,
    { beadTypes, options: scenario.options },
  );
  run.selection = selection;
  run.actual.push(selection);
  run.step++;
  hint = "";
}

function mark(value: "good" | "bad"): void {
  const scenario = currentScenario();
  if (saved.marks[scenario.id] === value) {
    delete saved.marks[scenario.id];
    persist();
    render();
    return;
  }
  saved.marks[scenario.id] = value;
  persist();
  if (value === "good") {
    const next = nextUnreviewed();
    if (next !== null) return goTo(next);
    render();
    return;
  }
  render();
  // Say why: focus the comment box of the step in question.
  const step = Math.min(run.step, scenario.steps.length - 1);
  main
    .querySelector<HTMLTextAreaElement>(`textarea[data-step="${step}"]`)
    ?.focus();
}

// --- Rendering -------------------------------------------------------------

function render(): void {
  document
    .querySelectorAll<HTMLButtonElement>(".modes button")
    .forEach((b) =>
      b.classList.toggle("active", b.dataset.mode === saved.mode),
    );
  document
    .querySelectorAll<HTMLInputElement>(".toggles input[data-flag]")
    .forEach((input) => {
      input.checked = saved.debug[input.dataset.flag as keyof Saved["debug"]];
    });
  renderProgress();
  if (saved.mode === "review") {
    renderScenarioList();
    renderScenario();
  } else {
    renderExampleList();
    renderPlay();
  }
}

function renderProgress(): void {
  const total = scenarios.length;
  const good = scenarios.filter((s) => saved.marks[s.id] === "good").length;
  const bad = scenarios.filter((s) => saved.marks[s.id] === "bad").length;
  const comments = commentCount(saved);
  document.querySelector<HTMLElement>(".bar-good")!.style.width =
    `${(100 * good) / total}%`;
  document.querySelector<HTMLElement>(".bar-bad")!.style.width =
    `${(100 * bad) / total}%`;
  const unreviewed = total - good - bad;
  document.querySelector(".progress-text")!.replaceChildren(
    `${good} ✓ · `,
    jumpLink(
      `${bad} ✗`,
      bad,
      "Go to the first scenario marked wrong",
      (s) => saved.marks[s.id] === "bad",
    ),
    " · ",
    jumpLink(
      `${unreviewed} unreviewed`,
      unreviewed,
      "Go to the first unreviewed scenario",
      (s) => !saved.marks[s.id],
    ),
    ` / ${total} · ${comments} comment${comments === 1 ? "" : "s"}`,
  );
}

/**
 * A count in the progress text that opens the first scenario it counts, in
 * review mode. Disabled when the count is 0.
 */
function jumpLink(
  text: string,
  count: number,
  title: string,
  counts: (scenario: Scenario) => boolean,
): HTMLButtonElement {
  const link = button(
    "jump-link",
    () => {
      const index = scenarios.findIndex(counts);
      if (index === -1) return;
      saved.mode = "review";
      goTo(index);
    },
    text,
  );
  link.disabled = count === 0;
  link.title = title;
  return link;
}

/** The contents with the selection drawn in place, and a readout of both. */
function stage(
  root: Scenario["root"],
  selection: Selection,
  options: InputOptions | undefined,
): HTMLElement[] {
  const range = rangeOf(root, selection, { beadTypes, options });
  const el = div("stage");
  for (const [flag, on] of Object.entries(saved.debug)) {
    el.classList.toggle(`show-${flag}`, on);
  }
  el.append(renderInput(root, selection, range, beadTypes));
  return [
    el,
    div("readout", `${formatSelection(selection)}, ${formatRange(range)}`),
  ];
}

function renderScenarioList(): void {
  sidebar.replaceChildren();
  const current = currentScenario();
  let lastGroup = "";
  for (const [index, scenario] of scenarios.entries()) {
    const group = scenario.groups.join(" › ");
    if (group !== lastGroup) {
      sidebar.append(div("group", group));
      lastGroup = group;
    }
    const markValue = saved.marks[scenario.id];
    const item = button("item" + (scenario === current ? " current" : ""), () =>
      goTo(index),
    );
    item.append(
      span(
        `status ${markValue ?? ""}`,
        markValue === "good" ? "✓" : markValue === "bad" ? "✗" : "○",
      ),
      span("name", scenario.name),
    );
    if (commentsOf(saved, scenario.id).length > 0) {
      item.append(span("has-comments", "💬"));
    }
    sidebar.append(item);
  }
  sidebar.querySelector(".current")?.scrollIntoView({ block: "nearest" });
}

function renderScenario(): void {
  const scenario = currentScenario();
  const done = run.step >= scenario.steps.length;
  const markValue = saved.marks[scenario.id];
  main.replaceChildren();

  main.append(
    div("crumbs", scenario.groups.join(" › ")),
    el("h2", "", scenario.name),
  );
  const meta = div("meta");
  meta.append(
    span("count", `Scenario ${currentIndex() + 1} of ${scenarios.length}`),
    span("expression", scenario.expression),
  );
  main.append(meta, optionsPanel(scenario.options ?? {}));
  main.append(...stage(scenario.root, run.selection, scenario.options));

  const status = div("status" + (hint ? " wrong" : done ? " done" : ""));
  status.textContent = hint
    ? hint
    : done
      ? "All steps done. Does it feel right?"
      : `Press ${keyName(scenario.steps[run.step].key, scenario.steps[run.step].shift)}`;
  main.append(status);

  const controls = div("controls");
  const good = button(
    "mark good" + (markValue === "good" ? " active" : ""),
    () => mark("good"),
    "✓ Feels right",
  );
  good.disabled = !done && markValue !== "good";
  good.title = done ? "" : "Finish every step first";
  controls.append(
    button(
      "",
      () => {
        resetRun();
        render();
      },
      "Reset",
    ),
    button("", () => goTo(currentIndex() - 1), "◀ Prev ["),
    button("", () => goTo(currentIndex() + 1), "Next ] ▶"),
    good,
    button(
      "mark bad" + (markValue === "bad" ? " active" : ""),
      () => mark("bad"),
      "✗ Feels wrong",
    ),
  );
  main.append(controls);

  const list = el("ol", "steps");
  li(list, "start", "", "Start", formatSelection(scenario.start));
  scenario.steps.forEach((step, i) => {
    const state =
      i < run.step ? "done" : i === run.step ? "current" : "pending";
    const item = li(
      list,
      `step ${state}`,
      (step.shift ? "⇧" : "") + keyGlyphs[step.key],
      keyName(step.key, step.shift),
      `expects ${formatStep(step.expected, step.range)}`,
    );
    const actual = run.actual[i];
    if (actual) {
      const range = rangeOf(scenario.root, actual, {
        beadTypes,
        options: scenario.options,
      });
      const differs =
        !sameSelection(actual, step.expected) ||
        (step.range !== undefined && !sameRange(range, step.range));
      if (differs) {
        item.append(
          div(
            "mismatch",
            `Differs from the test: got ${formatStep(actual, step.range && range)}`,
          ),
        );
      }
    }
    const box = document.createElement("textarea");
    box.rows = 1;
    box.placeholder = `Comment on step ${i + 1}…`;
    box.dataset.step = String(i);
    box.value = saved.comments[scenario.id]?.[i] ?? "";
    box.addEventListener("input", () => {
      (saved.comments[scenario.id] ??= {})[i] = box.value;
      if (box.value === "") delete saved.comments[scenario.id][i];
      persist();
      updateCommentIcon(scenario);
    });
    item.append(box);
  });
  main.append(list);
}

function updateCommentIcon(scenario: Scenario): void {
  const item = sidebar.querySelector(".current");
  if (!item) return;
  const has = commentsOf(saved, scenario.id).length > 0;
  const icon = item.querySelector(".has-comments");
  if (has && !icon) item.append(span("has-comments", "💬"));
  if (!has) icon?.remove();
}

function li(
  list: HTMLElement,
  className: string,
  glyph: string,
  label: string,
  detail: string,
): HTMLElement {
  const item = el("li", className);
  const head = div("step-head");
  const check = className.includes("done")
    ? "✓"
    : className.includes("current")
      ? "▶"
      : className === "start"
        ? "•"
        : "○";
  head.append(span("check", check));
  if (glyph) head.append(el("kbd", "", glyph));
  head.append(span("label", label), span("detail", detail));
  item.append(head);
  list.append(item);
  return item;
}

function renderExampleList(): void {
  sidebar.replaceChildren(div("group", "Examples"));
  examples.forEach((example, index) => {
    sidebar.append(
      button(
        "item" + (index === saved.example ? " current" : ""),
        () => {
          saved.example = index;
          playSelection = caret(0);
          persist();
          render();
        },
        example.name,
      ),
    );
  });
}

function renderPlay(): void {
  const example = examples[saved.example] ?? examples[0];
  main.replaceChildren(el("h2", "", example.name));
  const meta = div("meta");
  meta.append(
    span(
      "count",
      "Arrow keys, Home and End move the caret. Hold Shift to select.",
    ),
  );
  main.append(meta, optionsPanel(saved.playOptions, true));
  main.append(...stage(example.root, playSelection, saved.playOptions));

  const controls = div("controls");
  controls.append(
    button(
      "",
      () => {
        playSelection = caret(0);
        render();
      },
      "Reset",
    ),
  );
  main.append(controls);
}

const optionNames: (keyof InputOptions)[] = [
  "leftRightThroughColumns",
  "upDownToEdges",
];

/**
 * The input author's editing options: each one's value, and in free play a
 * switch for it.
 */
function optionsPanel(options: InputOptions, editable = false): HTMLElement {
  const panel = div("options");
  panel.append(div("options-title", "Editing options"));
  for (const name of optionNames) {
    const value = options[name];
    const row = el(
      editable ? "label" : "div",
      "option-row" + (value ? " on" : ""),
    );
    if (editable) {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = value ?? false;
      box.addEventListener("change", () => {
        saved.playOptions[name] = box.checked;
        persist();
        renderPlay();
      });
      row.append(box);
    }
    row.append(
      span("option-name", name),
      span(
        "option-value",
        value ? "on" : value === false || editable ? "off" : "off (default)",
      ),
    );
    panel.append(row);
  }
  return panel;
}

// --- Export ----------------------------------------------------------------

function refreshExport(): void {
  exportPanel.querySelector("textarea")!.value = exportReport(saved, scenarios);
}

document.querySelector("#export-toggle")!.addEventListener("click", () => {
  exportPanel.hidden = !exportPanel.hidden;
  if (!exportPanel.hidden) refreshExport();
});

document.querySelector("#copy")!.addEventListener("click", async () => {
  const area = exportPanel.querySelector("textarea")!;
  try {
    await navigator.clipboard.writeText(area.value);
  } catch {
    area.select();
    document.execCommand("copy");
  }
  const copied = exportPanel.querySelector<HTMLElement>(".copied")!;
  copied.hidden = false;
  setTimeout(() => (copied.hidden = true), 1500);
});

// --- Input -----------------------------------------------------------------

document.querySelectorAll<HTMLButtonElement>(".modes button").forEach((b) =>
  b.addEventListener("click", () => {
    saved.mode = b.dataset.mode as Saved["mode"];
    persist();
    render();
  }),
);

document
  .querySelectorAll<HTMLInputElement>(".toggles input[data-flag]")
  .forEach((input) =>
    input.addEventListener("change", () => {
      saved.debug[input.dataset.flag as keyof Saved["debug"]] = input.checked;
      persist();
      input.blur();
      render();
    }),
  );

window.addEventListener("keydown", (event) => {
  const target = event.target as HTMLElement;
  if (target.closest("textarea, input, select")) {
    if (event.key === "Escape") target.blur();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  if (saved.mode === "play") {
    if (!moveKeys.has(event.key)) return;
    event.preventDefault();
    const example = examples[saved.example] ?? examples[0];
    playSelection = moveSelection(
      { root: example.root, selection: playSelection },
      { key: event.key as MoveKey, shift: event.shiftKey },
      { beadTypes, options: saved.playOptions },
    ).selection;
    renderPlay();
    return;
  }

  if (event.key === "[") return goTo(currentIndex() - 1);
  if (event.key === "]") return goTo(currentIndex() + 1);
  if (!moveKeys.has(event.key)) return;
  event.preventDefault();
  const step = currentScenario().steps[run.step];
  if (!step) return;
  if (event.key === step.key && event.shiftKey === (step.shift ?? false)) {
    press({ key: step.key, shift: step.shift });
  } else {
    hint = `Ignored ${keyName(event.key, event.shiftKey)}. The next key is ${keyName(step.key, step.shift)}.`;
  }
  renderScenario();
});

// Buttons keep focus after a click; drop it so Space and Enter don't
// re-trigger them while the reviewer is using the keyboard.
document.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const active = document.activeElement;
  if (target.closest("button") && active instanceof HTMLButtonElement) {
    active.blur();
  }
});

// --- Helpers ---------------------------------------------------------------

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function div(className: string, text?: string): HTMLElement {
  return el("div", className, text);
}

function span(className: string, text?: string): HTMLElement {
  return el("span", className, text);
}

function button(
  className: string,
  onClick: () => void,
  text?: string,
): HTMLButtonElement {
  const b = el("button", className, text) as HTMLButtonElement;
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
}

resetRun();
render();
