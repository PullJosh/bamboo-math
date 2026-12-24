// A stand-in for pointer lock, for browsers that run in the background. On a
// Mac, a page that locks the pointer moves the computer's own cursor to the
// middle of its window and back, even when the browser is headless, and so
// from under the hand of whoever is using the computer.
//
// The page can't tell the difference: the lock is given and let go of with
// the same events, and Esc lets go of it. But the cursor stays visible and
// free, so looking around stops where it leaves the graph.

let locked: Element | null = null;

function lock(element: Element | null) {
  if (locked === element) return;
  locked = element;
  // After the caller is done, as the browser does it.
  setTimeout(() => document.dispatchEvent(new Event("pointerlockchange")));
}

/** Replaces the page's pointer lock with one that leaves the cursor alone. */
export function standInForPointerLock() {
  Object.defineProperty(Document.prototype, "pointerLockElement", {
    configurable: true,
    // An element taken off the page loses its lock.
    get: () => (locked?.isConnected ? locked : null),
  });
  Element.prototype.requestPointerLock = function () {
    lock(this);
    return Promise.resolve();
  };
  Document.prototype.exitPointerLock = () => lock(null);
  document.addEventListener("keydown", ({ key }) => {
    if (key === "Escape") lock(null);
  });
}
