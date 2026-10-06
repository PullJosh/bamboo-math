<script lang="ts">
  import { saved, type Saved } from "./store.svelte.js";

  const flags: {
    flag: keyof Saved["debug"];
    label: string;
    detail: string;
  }[] = [
    { flag: "beads", label: "Beads", detail: "Outline every bead" },
    { flag: "slots", label: "Slots", detail: "Outline every slot" },
    {
      flag: "absent",
      label: "Absent slots",
      detail: "Show optional slots that are left out",
    },
    { flag: "labels", label: "Labels", detail: "Name each bead and slot" },
    {
      flag: "anchor",
      label: "Anchor",
      detail: "Mark where the selection began",
    },
    {
      flag: "readout",
      label: "Selection readout",
      detail: "Write the selection and range below the input",
    },
  ];
</script>

<button
  type="button"
  class="settings-button"
  popovertarget="settings"
  title="Settings"
  aria-label="Settings"
>
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linejoin="round"
      d="M10.3 3h3.4l.5 2.4 1.7 1 2.3-.8 1.7 3-1.8 1.6v2l1.8 1.6-1.7 3-2.3-.8-1.7 1-.5 2.4h-3.4l-.5-2.4-1.7-1-2.3.8-1.7-3 1.8-1.6v-2L3.9 9.6l1.7-3 2.3.8 1.7-1z"
    />
    <circle
      cx="12"
      cy="12"
      r="3"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
    />
  </svg>
</button>

<div id="settings" class="settings" popover>
  <h2>Debug overlays</h2>
  {#each flags as { flag, label, detail } (flag)}
    <label>
      <input
        type="checkbox"
        bind:checked={saved.debug[flag]}
        onchange={(event) => event.currentTarget.blur()}
      />
      <span>
        {label}
        <small>{detail}</small>
      </span>
    </label>
  {/each}
</div>
