# Compute runs in web workers through a client that mirrors its exports

- **Status:** Accepted
- **Date:** 2026-12-06

Some math takes a long time: an integral with millions of waves, a curve whose special points are slow to prove. Compute's functions are synchronous, so on a page's main thread they freeze it while they run, and nothing can stop them. Budgets inside compute (as for an integral's cells) help where someone thought to add one, but they can't promise anything about math nobody has met yet.

So compute has two more entry points:

- `@math-libraries/compute/worker` gives `serveCompute()`, which a worker's module calls once to serve compute to the page.
- `@math-libraries/compute/client` gives `computeClient(create, { workers, deadline })`. It has every function compute exports, with the same name and arguments, each giving a promise of its usual value. Where a function returns a function, as `compileCurve` returns a sampler, the returned function is kept in the worker, with everything it remembers, and the client gives a `Compiled` function that calls it there. `each` calls it for many lists of arguments in one message, for work done at every pixel.

Each worker runs one request at a time, so a request's time is timed from when it starts. One that runs past the deadline has its worker terminated, which is the only way to stop JavaScript that's running, and fails with a `ComputeWorkerError` of kind `timedOut`. `create` makes a new worker in its place, and the functions the old one kept are made again, from the calls that made them, the next time they're called. Work is shared between up to `workers` workers. A compiled function stays with the worker that made it.

The client imports only compute's types, so a page that does its math through the client doesn't load compute's code on its main thread. The app makes the `Worker` itself, because how a worker's module is bundled depends on the bundler (`new URL("./compute.worker.ts", import.meta.url)` for Vite), and compute doesn't depend on a bundler or the DOM.

## Considered options

- **The worker code in each app**: rejected because the protocol, keeping compiled functions, deadlines, restarts and sharing between workers aren't specific to one app. The graphing calculator was the first to need them, and the explorer will be next.
- **Values reshaped for sending**, as a sample's points packed into a `Float64Array`: rejected for now because the client would no longer give compute's own types. Structured cloning a sample of a few thousand points takes well under a millisecond.
- **Cancelling calls with an `AbortSignal`**: left out. A call that has started can't be stopped short of terminating its worker, and the graph instead draws one view at a time with the latest view next, so nothing waits on a call it no longer wants for long.
- **One entry point for both sides**: rejected because importing the client would then load all of compute.

## Consequences

- A worker that's terminated loses everything its compiled functions remembered, as an integral's cells, so a deadline should be long enough that only math that won't finish meets it.
- A function compute exports with more than two overloads would lose the rest in the client's types.
- Arguments and values must survive structured cloning: nodes and scopes do, but a Svelte `$state` proxy doesn't, so an app sends `$state.snapshot`s.
- Running out of memory in a worker usually ends only the worker, but browsers don't promise that.
