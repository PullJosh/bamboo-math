<script lang="ts">
  import { MathInput } from "@math-libraries/type-svelte";
  import { typing, defaultKeyMap } from "@math-libraries/type";
</script>

<MathInput plugins={[typing({ keyMap: { ...defaultKeyMap, "/": "÷" } })]} />
