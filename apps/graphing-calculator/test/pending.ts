// Watches for what the graph is still waiting for, so that tests know when it
// is done without comparing pictures. Import this before the app, since it
// wraps what the app calls.
let pending = 0;

/** Counts `promise` as pending until it settles. */
function track<T>(promise: Promise<T>): Promise<T> {
  pending++;
  const done = () => void pending--;
  promise.then(done, done);
  return promise;
}

const frames = new Set<number>();
const requestFrame = window.requestAnimationFrame.bind(window);
const cancelFrame = window.cancelAnimationFrame.bind(window);
window.requestAnimationFrame = (callback) => {
  const id = requestFrame((time) => {
    frames.delete(id);
    callback(time);
  });
  frames.add(id);
  return id;
};
window.cancelAnimationFrame = (id) => {
  frames.delete(id);
  cancelFrame(id);
};

/** How many answers each of compute's workers still owes. */
const owed = new Map<Worker, number>();
const { postMessage, terminate } = Worker.prototype;
Worker.prototype.postMessage = function (
  this: Worker,
  ...args: [message: unknown]
) {
  if (!owed.has(this)) {
    owed.set(this, 0);
    this.addEventListener("message", () => {
      if (owed.has(this)) owed.set(this, owed.get(this)! - 1);
    });
  }
  postMessage.apply(this, args);
  // Letting go of a function is the one request with no answer.
  const { kind } = args[0] as { kind?: string };
  if (kind !== "dispose") owed.set(this, owed.get(this)! + 1);
};
Worker.prototype.terminate = function () {
  owed.delete(this);
  terminate.call(this);
};

const { requestAdapter } = GPU.prototype;
GPU.prototype.requestAdapter = function (...args) {
  return track(requestAdapter.apply(this, args));
};
const { requestDevice } = GPUAdapter.prototype;
GPUAdapter.prototype.requestDevice = function (...args) {
  return track(requestDevice.apply(this, args));
};
const { mapAsync } = GPUBuffer.prototype;
GPUBuffer.prototype.mapAsync = function (...args) {
  return track(mapAsync.apply(this, args));
};
const { submit } = GPUQueue.prototype;
GPUQueue.prototype.submit = function (...args) {
  submit.apply(this, args);
  void track(this.onSubmittedWorkDone());
};

const busy = () =>
  pending > 0 ||
  frames.size > 0 ||
  [...owed.values()].some((count) => count > 0) ||
  // An endless one, like the cursor's blink, is nothing to wait for.
  document
    .getAnimations()
    .some(
      (a) =>
        a.playState === "running" &&
        a.effect?.getComputedTiming().endTime !== Infinity,
    );

/** Waits until nothing has been pending for a tenth of a second. */
export async function idle(): Promise<void> {
  let since = performance.now();
  while (performance.now() - since < 100) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    if (busy()) since = performance.now();
  }
}
