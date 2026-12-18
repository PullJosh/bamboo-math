<script lang="ts">
  import { MathInput } from "@bamboo-math/input-svelte";
  import { typing } from "@bamboo-math/input";
</script>

<MathInput plugins={[typing({ keyMap: { "/": "÷" } })]} />
