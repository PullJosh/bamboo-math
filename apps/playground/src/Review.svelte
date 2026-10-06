<script lang="ts">
  import { isForPage, isMoveKey } from "./keys.js";
  import { currentScenario, run, step } from "./review.svelte.js";
  import ReviewBar from "./ReviewBar.svelte";
  import Scenario from "./Scenario.svelte";
  import ScenarioList from "./ScenarioList.svelte";
  import { keyName } from "./store.svelte.js";

  function onkeydown(event: KeyboardEvent): void {
    if (!isForPage(event)) return;
    if (event.key === "[") return step(-1);
    if (event.key === "]") return step(1);
    if (!isMoveKey(event.key)) return;
    event.preventDefault();
    const next = currentScenario().steps[run.step];
    if (!next) return;
    if (event.key === next.key && event.shiftKey === (next.shift ?? false)) {
      run.press({ key: next.key, shift: next.shift });
    } else {
      run.hint = `Ignored ${keyName(event.key, event.shiftKey)}. The next key is ${keyName(next.key, next.shift)}.`;
    }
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
