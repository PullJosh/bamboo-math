<script lang="ts">
  import { MathInput } from "@math-libraries/input-svelte";
  import { typing, defaultKeyMap } from "@math-libraries/input";
</script>

<MathInput plugins={[typing({ keyMap: { ...defaultKeyMap, "/": "÷" } })]} />
