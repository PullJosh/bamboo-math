<script lang="ts">
  import ExamplesPage from "../ExamplesPage.svelte";
  import Card from "./Card.svelte";
  import { sections } from "./examples.js";
</script>

<ExamplesPage packageId="structs" {sections}>
  {#snippet card(example)}
    <Card {example} />
  {/snippet}
</ExamplesPage>
