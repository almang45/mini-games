// Blocks the phone's back button and back swipe, so leaving a page takes the page's own
// links and buttons (a kid can't drop out of a game by accident). The browser can't really
// disable back: the page keeps one extra history entry on top, and when back steps off it,
// history.forward() steps straight back on. The page's own popstate/hashchange listeners
// never see either step, and the URL and state the page gave that entry stay as they were.
(function (root) {
  "use strict";

  // Chrome's back button and back swipe skip every entry of a page that pushed an entry
  // without a user activation, so the guard entry is pushed from the first tap or key press,
  // not on load. Stepping back with forward() adds no entries, so it needs no activation.
  const ARM_EVENTS = ["pointerup", "touchend", "keydown"];
  // If forward() goes nowhere (no entry ahead), stop waiting for its popstate.
  const RETURN_TIMEOUT_MS = 1000;
  // The hashchange that follows a popstate fires right after it, in the same traversal.
  const HASH_SETTLE_MS = 100;

  // Phones and tablets only: a desktop browser's back button keeps working. No hover test:
  // phones with a stylus (Galaxy S Pen) report hover, and they need the guard too.
  const isTouchDevice = (win) => win.matchMedia("(pointer: coarse)").matches;

  // The touchend that ends a scroll or a long press fires an arm event but carries no
  // activation, and a push from it would make Chrome skip the page on back.
  function hasActivation(win) {
    const activation = win.navigator && win.navigator.userActivation;
    return !activation || activation.isActive;
  }

  function install(win) {
    const history = win.history;
    let armed = false;
    let topLength = 0;
    let returning = false;
    let hiding = false;
    let returnTimer = null;
    let settleTimer = null;

    // A swallowed back must not scroll the page to where the entry underneath was.
    history.scrollRestoration = "manual";

    function arm() {
      if (armed || !hasActivation(win)) return;
      armed = true;
      ARM_EVENTS.forEach((type) => win.removeEventListener(type, arm, true));
      // No URL argument: the entry keeps the current URL, and file:// pages don't throw.
      history.pushState(history.state, "");
      topLength = history.length;
    }

    function stopHiding(afterMs) {
      clearTimeout(settleTimer);
      settleTimer = win.setTimeout(() => { hiding = false; }, afterMs);
    }

    // Listeners on window run in the order they were added, so this file loads in <head>
    // without defer: these run before a game's own popstate/hashchange listeners.
    win.addEventListener("popstate", (event) => {
      if (!armed) return;
      if (returning) {
        // forward() is back on the top entry.
        returning = false;
        clearTimeout(returnTimer);
        event.stopImmediatePropagation();
        stopHiding(HASH_SETTLE_MS);
        return;
      }
      if (history.length > topLength) {
        // A new entry (an in-page #link): not a back press, and it is the new top.
        topLength = history.length;
        return;
      }
      event.stopImmediatePropagation();
      returning = true;
      hiding = true;
      clearTimeout(returnTimer);
      returnTimer = win.setTimeout(() => {
        returning = false;
        stopHiding(0);
      }, RETURN_TIMEOUT_MS);
      history.forward();
    }, true);

    win.addEventListener("hashchange", (event) => {
      if (hiding) event.stopImmediatePropagation();
    }, true);

    ARM_EVENTS.forEach((type) => win.addEventListener(type, arm, true));
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { install };
  } else if (root.history && root.matchMedia && isTouchDevice(root)) {
    install(root);
  }
})(typeof window !== "undefined" ? window : globalThis);
