// Blocks the phone's back button and back swipe, so leaving a page takes the page's own
// links and buttons (a kid can't drop out of a game by accident). The browser can't really
// disable back: the page keeps one extra history entry on top, and when back pops it, the
// entry is pushed again and the pop is hidden from the page's own listeners.
(function (root) {
  "use strict";

  // Phones and tablets only: a desktop browser's back button keeps working.
  const isTouchDevice = () => root.matchMedia("(hover: none) and (pointer: coarse)").matches;

  // Chrome's back button skips history entries pushed without a user gesture, so the guard
  // entry is pushed from the first tap or key press, not on load.
  const ARM_EVENTS = ["pointerup", "touchend", "keydown"];
  const HASH_SETTLE_MS = 100;

  function install() {
    let armed = false;
    let swallowHash = false;
    let settleTimer = null;

    function arm() {
      if (armed) return;
      armed = true;
      ARM_EVENTS.forEach((type) => root.removeEventListener(type, arm, true));
      root.history.pushState(root.history.state, "", root.location.href);
    }

    // Listeners on window run in the order they were added, so this file loads in <head>
    // without defer: these run before a game's own popstate/hashchange listeners.
    root.addEventListener("popstate", (event) => {
      if (!armed) return;
      event.stopImmediatePropagation();
      root.history.pushState(root.history.state, "", root.location.href);
      // Back can also change the hash (a page that rewrote its URL with replaceState), and
      // that hashchange belongs to this same back press.
      swallowHash = true;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => { swallowHash = false; }, HASH_SETTLE_MS);
    }, true);

    root.addEventListener("hashchange", (event) => {
      if (!swallowHash) return;
      swallowHash = false;
      event.stopImmediatePropagation();
      // Put back the URL the page had before back was pressed.
      root.history.replaceState(root.history.state, "", event.oldURL);
    }, true);

    ARM_EVENTS.forEach((type) => root.addEventListener(type, arm, true));
  }

  if (root.history && root.matchMedia && isTouchDevice()) install();
})(window);
