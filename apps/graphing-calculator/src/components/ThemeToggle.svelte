<script lang="ts">
  // Chooses whether the calculator is light, dark, or as the system is.
  import { appearance, type Choice } from "./appearance.svelte";

  const choices: readonly { value: Choice; name: string }[] = [
    { value: "light", name: "Light" },
    { value: "dark", name: "Dark" },
    { value: "system", name: "System" },
  ];
</script>

<fieldset>
  <legend>Theme</legend>
  {#each choices as { value, name } (value)}
    <label title={name}>
      <input
        type="radio"
        name="theme"
        aria-label={name}
        {value}
        bind:group={appearance.choice}
      />
      <svg viewBox="0 0 16 16" aria-hidden="true">
        {#if value === "light"}
          <circle cx="8" cy="8" r="2.75" />
          <path
            d="M8 1.5v1.25M8 13.25v1.25M1.5 8h1.25M13.25 8h1.25M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9"
          />
        {:else if value === "dark"}
          <path d="M13.5 9.6A5.9 5.9 0 0 1 6.4 2.5a5.9 5.9 0 1 0 7.1 7.1z" />
        {:else}
          <rect x="1.75" y="2.75" width="12.5" height="8.5" rx="1.25" />
          <path d="M5.5 13.75h5" />
        {/if}
      </svg>
    </label>
  {/each}
</fieldset>

<style>
  fieldset {
    display: flex;
    margin: 0;
    padding: 0.0625rem;
    border: 1px solid light-dark(#ccc, #757575);
    border-radius: 0.4375rem;
    background: light-dark(#f1f1f1, #232323);
  }
  legend,
  input {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  label {
    position: relative;
    display: grid;
    place-content: center;
    width: 1.625rem;
    height: 1.5rem;
    border-radius: 0.3125rem;
    color: light-dark(#555, #d4d4d4);
    cursor: pointer;
  }
  label:hover {
    background: light-dark(rgba(0, 0, 0, 0.06), rgba(255, 255, 255, 0.14));
    color: light-dark(#111, #f5f5f5);
  }
  label:active {
    background: light-dark(rgba(0, 0, 0, 0.12), rgba(255, 255, 255, 0.24));
  }
  label:has(:checked) {
    background: light-dark(#fff, #626262);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    color: light-dark(#111, #f5f5f5);
  }
  label:has(:focus-visible) {
    outline: 2px solid light-dark(#2d70b3, #5a9fe0);
    outline-offset: 1px;
  }
  svg {
    width: 0.875rem;
    height: 0.875rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
