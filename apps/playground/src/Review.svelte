<script lang="ts">
  import { isModifierKey, keyPressOf } from "./keys.js";
  import { currentScenario, run, step } from "./review.svelte.js";
  import ReviewBar from "./ReviewBar.svelte";
  import Scenario from "./Scenario.svelte";
  import ScenarioList from "./ScenarioList.svelte";
  import { samePress } from "./scenarios.js";
  import { keyName } from "./store.svelte.js";

  // The input only shows the state. Key presses go to the review: they're
  // caught on the window before they reach the input, and the next step's
  // key press is pressed from the scenario runner.

  /**
   * Whether an event is for the review, and not typed into a text box or
   * dialog. The input's own hidden textarea is the review's. Escape leaves a
   * text box for the input.
   */
  function isForReview(event: KeyboardEvent): boolean {
    if (isInInput(event)) {
      event.stopPropagation();
      return true;
    }
    const target = event.target as Element;
    if (target.closest("textarea, input, select, dialog")) {
      if (event.key === "Escape") run.input?.focus();
      return false;
    }
    return true;
  }

  /** Whether an event is aimed at the input, at its hidden textarea. */
  function isInInput(event: Event): boolean {
    return run.input?.element.contains(event.target as Node) ?? false;
  }

  function onkeydown(event: KeyboardEvent): void {
    if (!isForReview(event) || isModifierKey(event.key)) return;
    const press = keyPressOf(event);
    const next = currentScenario().steps[run.step];
    // The next step's key press wins over the page's own keys, so that a
    // scenario can type [ and ].
    if (next && samePress(press, next.press)) {
      event.preventDefault();
      run.press(next.press);
      return;
    }
    const shortcut = event.metaKey || event.ctrlKey || event.altKey;
    if (!shortcut && event.key === "[") return step(-1);
    if (!shortcut && event.key === "]") return step(1);
    if (next && run.handles(press)) {
      event.preventDefault();
      run.hint = `Ignored ${keyName(press)}. The next key is ${keyName(next.press)}.`;
      return;
    }
    // Leave the rest to the page and the browser, but not plain keys in the
    // input: they'd move its textarea's caret, which the input takes as a
    // swipe. Tab and Escape still leave it.
    const browserShortcut = event.metaKey || event.ctrlKey;
    if (
      isInInput(event) &&
      !browserShortcut &&
      event.key !== "Tab" &&
      event.key !== "Escape"
    ) {
      event.preventDefault();
    }
  }

  // Copy, cut and paste never reach the input either.
  function onclipboard(event: ClipboardEvent): void {
    if (!isInInput(event)) return;
    event.stopPropagation();
    event.preventDefault();
  }

  // After a click on a button, back to the input, so the caret stays in view
  // and keys don't press the button again.
  function onclick(event: MouseEvent): void {
    const active = document.activeElement;
    if (
      (event.target as Element).closest("button") &&
      (active === document.body || active instanceof HTMLButtonElement)
    ) {
      run.input?.focus();
    }
  }

  $effect(() => run.input?.focus());
</script>

<svelte:window
  onkeydowncapture={onkeydown}
  oncopycapture={onclipboard}
  oncutcapture={onclipboard}
  onpastecapture={onclipboard}
  {onclick}
/>

<ReviewBar />
<div class="layout">
  <aside class="sidebar">
    <ScenarioList />
  </aside>
  <main>
    <Scenario />
  </main>
</div>
