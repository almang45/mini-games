// shared/back-guard.js against a fake window whose history follows the browser's rules:
// back/forward are async and fire popstate, then hashchange when the fragment differs.
const assert = require("assert");
const { install } = require("../../back-guard.js");

let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const hashOf = (url) => (url.includes("#") ? url.slice(url.indexOf("#")) : "");

function fakeWindow(startUrl) {
  const win = new EventTarget();
  const entries = [{ url: startUrl, state: null }];
  let index = 0;
  const pushes = [];

  function traverse(delta) {
    setTimeout(() => {
      const target = index + delta;
      if (target < 0 || target >= entries.length) return;
      const oldURL = entries[index].url;
      index = target;
      const pop = new Event("popstate");
      pop.state = entries[index].state;
      win.dispatchEvent(pop);
      if (hashOf(oldURL) !== hashOf(entries[index].url)) {
        const hash = new Event("hashchange");
        hash.oldURL = oldURL;
        hash.newURL = entries[index].url;
        win.dispatchEvent(hash);
      }
    }, 0);
  }

  win.history = {
    scrollRestoration: "auto",
    get length() { return entries.length; },
    get state() { return entries[index].state; },
    pushState(state, title, url) {
      pushes.push({ argCount: arguments.length, url });
      entries.splice(index + 1, entries.length, { url: url === undefined ? entries[index].url : url, state });
      index++;
    },
    replaceState(state, title, url) {
      entries[index] = { url: url === undefined ? entries[index].url : url, state };
    },
    back() { traverse(-1); },
    forward() { traverse(1); },
  };
  win.setTimeout = setTimeout;
  win.location = { get href() { return entries[index].url; } };
  // A fragment link: a new entry, then popstate and hashchange.
  win.followFragment = (hash) => {
    const oldURL = entries[index].url;
    win.history.pushState(null, "", oldURL.split("#")[0] + hash);
    const pop = new Event("popstate");
    pop.state = null;
    win.dispatchEvent(pop);
    const change = new Event("hashchange");
    change.oldURL = oldURL;
    change.newURL = entries[index].url;
    win.dispatchEvent(change);
  };
  win.tap = () => win.dispatchEvent(new Event("pointerup"));
  win.pushes = pushes;
  return win;
}

// The page's own listeners, added after the guard as in a real page.
function pageListeners(win) {
  const seen = [];
  win.addEventListener("popstate", () => seen.push("popstate"));
  win.addEventListener("hashchange", (e) => seen.push("hashchange " + hashOf(e.newURL)));
  return seen;
}

(async function run() {
  {
    const win = fakeWindow("https://x/game/");
    install(win);
    ok("scroll restoration is manual", win.history.scrollRestoration === "manual");
    ok("nothing is pushed before a tap", win.history.length === 1);
    win.tap();
    win.tap();
    ok("the first tap pushes one entry", win.history.length === 2);
    ok("the push passes no URL, so file:// pages don't throw", win.pushes[0].argCount === 2);
  }

  {
    const win = fakeWindow("https://x/game/");
    const activation = { isActive: false };
    win.navigator = { userActivation: activation };
    install(win);
    win.tap();
    ok("a touch with no activation (a scroll) pushes nothing", win.history.length === 1);
    activation.isActive = true;
    win.tap();
    ok("the next real tap pushes the guard entry", win.history.length === 2);
  }

  {
    const win = fakeWindow("https://x/ludo/");
    install(win);
    const seen = pageListeners(win);
    win.tap();
    win.history.replaceState({ room: "ABCD" }, "", "https://x/ludo/?room=ABCD");
    win.history.back();
    await tick(20);
    ok("back stays on the page's URL, query included", win.location.href === "https://x/ludo/?room=ABCD", win.location.href);
    ok("back keeps the page's history state", win.history.state && win.history.state.room === "ABCD");
    ok("the page never sees the back press", seen.length === 0, seen);
    win.history.back();
    await tick(20);
    win.history.back();
    await tick(20);
    ok("repeated back presses stay too", win.location.href === "https://x/ludo/?room=ABCD", win.location.href);
    ok("no entries are added by back presses", win.history.length === 2, win.history.length);
  }

  {
    const win = fakeWindow("https://x/freecell/#100");
    install(win);
    const seen = pageListeners(win);
    win.tap();
    win.history.replaceState(null, "", "https://x/freecell/#200");
    win.history.back();
    await tick(150);
    ok("a hash the page rewrote survives back", win.location.href === "https://x/freecell/#200", win.location.href);
    ok("neither hashchange reaches the page", seen.length === 0, seen);
  }

  {
    const win = fakeWindow("https://x/");
    install(win);
    const seen = pageListeners(win);
    win.tap();
    win.followFragment("#kids");
    ok("a fragment link reaches the page", seen.join() === "popstate,hashchange #kids", seen);
    ok("a fragment link keeps its URL", win.location.href === "https://x/#kids");
    await tick(150);
    seen.length = 0;
    win.history.back();
    await tick(150);
    ok("back after a fragment link stays on it", win.location.href === "https://x/#kids", win.location.href);
    ok("and the page doesn't see it", seen.length === 0, seen);
    win.followFragment("#cards");
    ok("a later fragment link still works", seen.join() === "popstate,hashchange #cards", seen);
  }

  {
    const win = fakeWindow("https://x/game/");
    install(win);
    const seen = pageListeners(win);
    win.followFragment("#a");
    win.history.back();
    await tick(20);
    ok("before the first tap back works as usual", win.location.href === "https://x/game/", win.location.href);
    ok("and the page sees its events", seen.join() === "popstate,hashchange #a,popstate,hashchange ", seen);
  }

  console.log("back-guard.test.js: " + passed + " assertions passed");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
