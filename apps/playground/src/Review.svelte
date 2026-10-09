<script lang="ts">
  import { isForInput, isForPage, isModifierKey, keyPressOf } from "./keys.js";
  import { currentScenario, run, step } from "./review.svelte.js";
  import ReviewBar from "./ReviewBar.svelte";
  import Scenario from "./Scenario.svelte";
  import ScenarioList from "./ScenarioList.svelte";
  import { samePress } from "./scenarios.js";
  import { keyName } from "./store.svelte.js";

  function onkeydown(event: KeyboardEvent): void {
    if (!isForInput(event) || isModifierKey(event.key)) return;
    const press = keyPressOf(event);
    const next = currentScenario().steps[run.step];
    // The next step's key press wins over the page's own keys, so that a
    // scenario can type [ and ].
    if (next && samePress(press, next.press)) {
      event.preventDefault();
      run.press(next.press);
      return;
    }
    if (isForPage(event) && event.key === "[") return step(-1);
    if (isForPage(event) && event.key === "]") return step(1);
    // Leave keys the input wouldn't take to the page and the browser.
    if (!next || !run.handles(press)) return;
    event.preventDefault();
    run.hint = `Ignored ${keyName(press)}. The next key is ${keyName(next.press)}.`;
  }
</script>

<svelte:window {onkeydown} />

<ReviewBar />
<div class="layout">
  <aside class="sidebar">
    <ScenarioList />
  </aside>
  <main>
    <Scenario />
  </main>
</div>
