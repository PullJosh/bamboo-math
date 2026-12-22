<script lang="ts">
  // One math input with a control for every built-in plugin and its options.
  import {
    readStrand,
    type FractionsOptions,
    type MatrixResizingOptions,
    type PluginList,
  } from "@bamboo-math/input";
  import { createInput, type Input } from "@bamboo-math/input/dom";
  import { parseLatex } from "@bamboo-math/parse-latex";
  import type { Strand } from "@bamboo-math/strands";
  import { defaultFunctions } from "@bamboo-math/structs";
  import { onMount } from "svelte";
  import RecordOption from "./RecordOption.svelte";
  import {
    codeFor,
    defaultsDescriptions,
    defaultsPlugins,
    extraDescriptions,
    extraPlugins,
    numeratorRules,
    offInDefaults,
    pluginsFrom,
    startingSettings,
    type PluginName,
    type Settings,
  } from "./settings";

  const examples = [
    {
      name: "Names, brackets and a matrix",
      latex: String.raw`f(x,y)=-\sin x+((2.5+e)(y-(1+v_{max})))+\frac{\pi}{g}+\begin{bmatrix}1&2\\3&4\end{bmatrix}`,
    },
    {
      name: "Roots, sums, integrals and limits",
      latex: String.raw`\sum_{n=0}^{3}\frac{n}{2}+\int_0^1\sqrt{x}dx+\lim_{x\to0}x`,
    },
    {
      name: "A system and a piecewise function",
      latex: String.raw`\begin{cases}x+y=7\\x-y=1\end{cases}+\begin{cases}1&x>0\\0&x<0\end{cases}`,
    },
    { name: "Nothing", latex: "" },
  ];
  const contentsOf = (latex: string): Strand => parseLatex(latex).result ?? [];

  const startingPlugins = pluginsFrom(startingSettings);

  let element: HTMLElement;
  let input: Input;
  let settings = $state.raw(startingSettings);
  let plugins = $state.raw<PluginList>(startingPlugins);
  let contents = $state.raw(contentsOf(examples[0]!.latex));
  let error = $state<string>();
  // The handle's CSS custom properties, which aren't options of the plugin.
  let handleSize = $state("");
  let handleColor = $state("");

  onMount(() => {
    input = createInput(element, {
      plugins: startingPlugins,
      value: contents,
      label: "Math",
      structsContext: {
        functions: [
          ...defaultFunctions,
          { name: "f", parenthesesRequired: true },
        ],
      },
    });
    input.on("input", (state) => {
      contents = state.root;
    });
    return () => input.destroy();
  });

  /** Makes a change to the input, or shows why the input refused it. */
  const attempt = (change: () => void): boolean => {
    try {
      change();
      error = undefined;
      return true;
    } catch (thrown) {
      error = thrown instanceof Error ? thrown.message : String(thrown);
      return false;
    }
  };

  const apply = (next: Settings): boolean =>
    attempt(() => {
      const list = pluginsFrom(next);
      input.plugins = list;
      settings = next;
      plugins = list;
    });

  const toggle = (name: PluginName, checkbox: HTMLInputElement) => {
    const on = new Set(settings.on);
    if (checkbox.checked) on.add(name);
    else on.delete(name);
    // The input keeps its plugins when it refuses a list, so the box does too.
    if (!apply({ ...settings, on })) checkbox.checked = !checkbox.checked;
  };

  /** Sets one option of a plugin, or leaves it out when it's `undefined`. */
  const setOption = <Name extends keyof Settings["options"]>(
    name: Name,
    options: NonNullable<Settings["options"][Name]>,
  ) => {
    const given = Object.entries({ ...settings.options[name], ...options });
    apply({
      ...settings,
      options: {
        ...settings.options,
        [name]: Object.fromEntries(given.filter(([, v]) => v !== undefined)),
      },
    });
  };

  const load = (latex: string) => {
    attempt(() => {
      input.value = contentsOf(latex);
      contents = input.value;
    });
  };
</script>

<div class="stage">
  <span
    class="math"
    bind:this={element}
    style:--bamboo-matrix-resize-size={handleSize.trim() || undefined}
    style:--bamboo-matrix-resize-color={handleColor.trim() || undefined}
  ></span>
  <p class="error" role="alert">
    {#if error}
      The input refused that and is unchanged: {error}
    {/if}
  </p>
</div>

<p>
  Contents:
  {#each examples as { name, latex } (name)}
    <button type="button" onclick={() => load(latex)}>{name}</button>
    {" "}
  {/each}
</p>

<p>
  <code>readStrand(input.value, {"{ plugins }"})</code>:
  <output>{readStrand(contents, { plugins })}</output>
</p>

<pre><code>{codeFor(settings)}</code></pre>

{#snippet plugin(name: PluginName, description: string)}
  <div class="plugin">
    <label>
      <input
        type="checkbox"
        checked={settings.on.has(name)}
        onchange={(event) => toggle(name, event.currentTarget)}
      />
      <code>{name}</code>
    </label>
    <p>{description}</p>
    {#if name === "typing"}
      <fieldset disabled={!settings.on.has(name)}>
        <legend><code>keyMap</code></legend>
        <p>
          Adds to the defaults, where <code>*</code> types ⋅ and
          <code>-</code> types −. <code>null</code> removes a default.
        </p>
        <RecordOption
          keyLabel="Key"
          valueLabel="types"
          onchange={(keyMap) => setOption("typing", { keyMap })}
        />
      </fieldset>
    {:else if name === "screenReader"}
      <fieldset disabled={!settings.on.has(name)}>
        <legend><code>spokenFunctions</code></legend>
        <p>
          Adds to the defaults, such as "sine" for <code>sin</code>.
          <code>null</code> removes a default.
        </p>
        <RecordOption
          keyLabel="Function"
          valueLabel="is read"
          onchange={(spokenFunctions) =>
            setOption("screenReader", { spokenFunctions })}
        />
      </fieldset>
    {:else if name === "fractions"}
      <fieldset disabled={!settings.on.has(name)}>
        <legend>Options</legend>
        <label>
          <input
            type="checkbox"
            checked
            onchange={(event) =>
              setOption("fractions", {
                slashKey: event.currentTarget.checked ? undefined : false,
              })}
          />
          <code>slashKey</code>
        </label>
        <label>
          <code>numeratorRule</code>
          <select
            onchange={(event) => {
              const chosen = event.currentTarget.value;
              setOption("fractions", {
                numeratorRule: numeratorRules.find(
                  ({ code }) => code === chosen,
                )?.rule,
              } satisfies FractionsOptions);
            }}
          >
            <option value="">the default</option>
            {#each numeratorRules as { code } (code)}
              <option value={code}>{code}</option>
            {/each}
          </select>
        </label>
      </fieldset>
    {:else if name === "uprightNames"}
      <fieldset disabled={!settings.on.has(name)}>
        <legend>Options</legend>
        <label>
          <input
            type="checkbox"
            onchange={(event) =>
              setOption("uprightNames", {
                uprightLetterConstants:
                  event.currentTarget.checked || undefined,
              })}
          />
          <code>uprightLetterConstants</code>
        </label>
      </fieldset>
    {:else if name === "matrixResizing"}
      <fieldset disabled={!settings.on.has(name)}>
        <legend>Options</legend>
        <label>
          <code>handle</code>
          <select
            onchange={(event) =>
              setOption("matrixResizing", {
                handle: (event.currentTarget.value ||
                  undefined) as MatrixResizingOptions["handle"],
              })}
          >
            <option value="">"corner" (the default)</option>
            <option value="circle">"circle"</option>
            <option value="triangle">"triangle"</option>
            <option value="grip">"grip"</option>
          </select>
        </label>
        <label>
          <code>sizeLabel</code>
          <select
            onchange={(event) => {
              const chosen = event.currentTarget.value;
              setOption("matrixResizing", {
                sizeLabel:
                  chosen === "false"
                    ? false
                    : ((chosen ||
                        undefined) as MatrixResizingOptions["sizeLabel"]),
              });
            }}
          >
            <option value="">"below" (the default)</option>
            <option value="above">"above"</option>
            <option value="left">"left"</option>
            <option value="right">"right"</option>
            <option value="false">false</option>
          </select>
        </label>
        <p>
          <code>handle</code> also takes a function that draws your own. The handle's
          size and color are set in CSS:
        </p>
        <label>
          <code>--bamboo-matrix-resize-size</code>
          <input
            type="text"
            size="8"
            placeholder="0.6em"
            bind:value={handleSize}
          />
        </label>
        <label>
          <code>--bamboo-matrix-resize-color</code>
          <input
            type="text"
            size="8"
            placeholder="crimson"
            bind:value={handleColor}
          />
        </label>
      </fieldset>
    {/if}
  </div>
{/snippet}

<h2>In <code>defaults()</code></h2>
{#each defaultsPlugins.filter((n) => !offInDefaults.includes(n)) as name (name)}
  {@render plugin(name, defaultsDescriptions[name])}
{/each}

<h2>In <code>defaults()</code>, turned off</h2>
{#each offInDefaults as name (name)}
  {@render plugin(name, defaultsDescriptions[name])}
{/each}

<h2>Not in <code>defaults()</code></h2>
{#each extraPlugins as name (name)}
  {@render plugin(name, extraDescriptions[name])}
{/each}

<style>
  /* Kept in view, so a change further down the page can be seen. */
  .stage {
    position: sticky;
    top: 0;
    z-index: 1;
    padding-block: 0.5rem;
    background: Canvas;
  }
  .math {
    box-sizing: border-box;
    width: 100%;
    font-size: 1.5rem;
  }
  .error {
    margin: 0.25rem 0 0;
    color: firebrick;
  }
  .plugin {
    margin-block: 1rem;
  }
  .plugin p {
    margin-block: 0.25rem;
  }
  fieldset {
    margin-top: 0.5rem;
  }
  fieldset label {
    margin-right: 1rem;
  }
</style>
