<script lang="ts">
  // Settings for reading LaTeX into a strand: the tokens written as char
  // beads beyond the default symbols.
  import type { LatexSettings } from "../shared/conversions";

  let {
    settings,
    onchange,
  }: { settings: LatexSettings; onchange: (settings: LatexSettings) => void } =
    $props();

  function setSymbol(index: number, patch: { token?: string; chars?: string }) {
    onchange({
      symbols: settings.symbols.map((symbol, i) =>
        i === index ? { ...symbol, ...patch } : symbol,
      ),
    });
  }
</script>

<fieldset>
  <legend>Symbols</legend>
  <p class="help">
    Tokens read as characters, beyond the defaults, such as <code>\degree</code>
    as <code>°</code>.
  </p>
  {#each settings.symbols as symbol, i (i)}
    <div class="row">
      <input
        class="mono"
        placeholder="\degree"
        aria-label="Token"
        value={symbol.token}
        oninput={(event) => setSymbol(i, { token: event.currentTarget.value })}
      />
      <span class="arrow">→</span>
      <input
        class="mono"
        placeholder="°"
        aria-label="Characters"
        value={symbol.chars}
        oninput={(event) => setSymbol(i, { chars: event.currentTarget.value })}
      />
      <button
        class="remove"
        aria-label="Remove symbol"
        onclick={() =>
          onchange({ symbols: settings.symbols.filter((_, j) => j !== i) })}
        >×</button
      >
    </div>
  {/each}
  <button
    class="add"
    onclick={() =>
      onchange({ symbols: [...settings.symbols, { token: "", chars: "" }] })}
    >+ Add symbol</button
  >
</fieldset>
