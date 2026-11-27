<script lang="ts">
  // Settings for parsing a strand into a struct: which of the default
  // grammar's pieces are on and their options, and the structs context.
  import { untrack } from "svelte";
  import { grammarPieces, type StructsSettings } from "../shared/conversions";

  let {
    settings,
    onchange,
  }: {
    settings: StructsSettings;
    onchange: (settings: StructsSettings) => void;
  } = $props();

  const set = (patch: Partial<StructsSettings>) =>
    onchange({ ...settings, ...patch });

  // Lists are typed as text, kept here so a trailing comma isn't lost. They
  // start from the settings; the page remounts this to reset them.
  const listText = (list: readonly string[]) => list.join(", ");
  const parseList = (text: string) =>
    text
      .split(/[,\s]+/)
      .map((name) => name.trim())
      .filter((name) => name !== "");

  let symbols = $state(untrack(() => listText(settings.symbols)));
  let functions = $state(untrack(() => listText(settings.functions)));
  let indexed = $state(untrack(() => listText(settings.indexed)));
</script>

<fieldset>
  <legend>Grammar pieces</legend>
  <div class="checks">
    {#each grammarPieces as piece (piece)}
      <label>
        <input
          type="checkbox"
          checked={settings.pieces[piece]}
          onchange={(event) =>
            set({
              pieces: {
                ...settings.pieces,
                [piece]: event.currentTarget.checked,
              },
            })}
        />
        {piece}
      </label>
    {/each}
  </div>
</fieldset>

<fieldset disabled={!settings.pieces.names}>
  <legend>Names</legend>
  <label class="field">
    <span>Multi-letter symbols</span>
    <input
      class="mono"
      placeholder="cost, speed"
      value={symbols}
      oninput={(event) => {
        symbols = event.currentTarget.value;
        set({ symbols: parseList(symbols) });
      }}
    />
  </label>
</fieldset>

<fieldset disabled={!settings.pieces.brackets}>
  <legend>Brackets</legend>
  <div class="checks">
    <span class="label">(a, b) is</span>
    {#each ["tuple", "interval"] as const as kind (kind)}
      <label>
        <input
          type="radio"
          name="round-pair"
          checked={settings.roundPair === kind}
          onchange={() => set({ roundPair: kind })}
        />
        {kind === "tuple" ? "a point" : "an open interval"}
      </label>
    {/each}
  </div>
</fieldset>

<fieldset>
  <legend>Context</legend>
  <div class="checks">
    <span class="label">Constants</span>
    {#each ["e", "i"] as const as letter (letter)}
      <label>
        <input
          type="checkbox"
          checked={settings.constants[letter]}
          onchange={(event) =>
            set({
              constants: {
                ...settings.constants,
                [letter]: event.currentTarget.checked,
              },
            })}
        />
        <span class="mono">{letter}</span>
      </label>
    {/each}
  </div>
  <div class="checks">
    <label>
      <input
        type="checkbox"
        checked={settings.knownFunctions}
        onchange={(event) =>
          set({ knownFunctions: event.currentTarget.checked })}
      />
      Known functions: sin, log, …
    </label>
  </div>
  <label class="field">
    <span>Functions called with parentheses</span>
    <input
      class="mono"
      placeholder="f, g"
      value={functions}
      oninput={(event) => {
        functions = event.currentTarget.value;
        set({ functions: parseList(functions) });
      }}
    />
  </label>
  <label class="field">
    <span>Names with index subscripts</span>
    <input
      class="mono"
      placeholder="x, a"
      value={indexed}
      oninput={(event) => {
        indexed = event.currentTarget.value;
        set({ indexed: parseList(indexed) });
      }}
    />
  </label>
</fieldset>
