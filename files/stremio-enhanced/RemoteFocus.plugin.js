/**
 * @name RemoteFocus
 * @description Makes Stremio's arrow-key focus feel like a TV app: keeps your place, keeps focus on screen and visible.
 * @version 0.4.0
 * @author asher
 */
// Stremio Web already moves focus with the arrow keys (its own spatial
// navigation). This plugin does not replace that. It fixes what is around it:
// 1. Back puts focus on the item you opened, not on the top tab bar.
// 2. Focus never stays on nothing (BODY). After a page change, it goes to the
//    first useful item (play, episode, stream).
// 3. The focused item scrolls to the middle of the screen, so it is never
//    at the edge or off screen.
// 4. The focused item gets the Phosphor focus look: a 1 px white ring and a
//    hard shadow. Focus never changes the fill of the item.
// 5. Arrows skip the open search text box, because it traps them. They do
//    reach the search button in the nav bar.
(function () {
  const DEBUG = true;
  const log = (m) => { if (DEBUG) console.log("[Plugin] [RemoteFocus] " + m); };

  // --- 4. the focus ring (Phosphor spec) ---
  // Drawn inside the element (negative offset), because many of Stremio's
  // tiles sit in boxes with overflow: hidden, which would cut an outer one.
  const style = document.createElement("style");
  style.textContent = `
    :focus {
      outline: 1px solid #ffffff !important;
      outline-offset: -1px !important;
      box-shadow: 0 1px 2px rgba(0,0,0,.9), 0 4px 10px rgba(0,0,0,.45) !important;
    }
  `;
  document.head.appendChild(style);

  // --- helpers ---
  const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
  const BACK_KEYS = ["BrowserBack", "GoBack"];
  const SEARCH = '[class*="search-input"], [class*="search-bar"]';
  // The top bar. Its height is about 70 px in a 1080 px tall window.
  const NAV_BAR_BOTTOM = 70;

  // A visible box, with room to see it. Stremio hides old pages as 0x0.
  function visible(el) {
    if (!el || el === document.body || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (!(r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight)) return false;
    // Plugins leave invisible parts in the page (dx.bi has a see-through
    // file input over the whole window, and a hidden "Cancel" button).
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    return !(el.tagName === "INPUT" && el.type === "file");
  }

  function inNavBar(el) { return el.getBoundingClientRect().top < NAV_BAR_BOTTOM; }

  function focusable(el) {
    return el.tabIndex >= 0 && !el.disabled && !el.matches(SEARCH) && !el.closest(SEARCH) && visible(el);
  }

  // A name for an element that survives a re-render: Stremio builds new
  // elements when you go back to a page, so the old object is gone.
  function identity(el) {
    const label = (el.getAttribute("aria-label") || el.getAttribute("title") || el.innerText || "")
      .replace(/\s+/g, " ").trim().slice(0, 60);
    const stem = (typeof el.className === "string" ? el.className.split(/\s+/)[0] : "")
      .replace(/-[A-Za-z0-9_]{5}$/, ""); // drop the CSS-module hash
    return { tag: el.tagName, stem, label };
  }

  function find(id) {
    for (const el of document.querySelectorAll(id.tag)) {
      if (!focusable(el)) continue;
      const now = identity(el);
      if (now.stem === id.stem && now.label === id.label) return el;
    }
    return null;
  }

  // What a page is for, by its address: the items focus should start on.
  // Matched on class name stems (Stremio's classes are "<stem>-<hash>").
  //   show or film page: episodes ("video") and streams
  //   board, library, discover, search: titles ("meta-item"), and on the
  //   board dx.bi's continue-watching cards ("dxe-air")
  function preferredFor(route) {
    if (/^#\/detail/.test(route)) return /(^|\s)((video|stream)-|phx-start)/;
    if (/^#\/(library|discover|search)/.test(route) || route === "" || route === "#/") return /(^|\s)(meta-item-link|dxe-air|phx-card)/;
    return null;
  }

  // The first useful item on a page: the first preferred item, in reading
  // order below the top bar. strict: return nothing if no preferred item
  // has loaded yet, instead of falling back to the first item of any kind.
  function firstItem(strict) {
    const items = [...document.querySelectorAll("a, button, input, select, [tabindex]")]
      .filter((el) => focusable(el) && !inNavBar(el));
    const pos = (el) => el.getBoundingClientRect();
    // rows are 20 px tall, so items a little out of line still count as one row
    items.sort((a, b) => (Math.round(pos(a).top / 20) - Math.round(pos(b).top / 20)) || (pos(a).left - pos(b).left));
    const want = preferredFor(location.hash);
    const preferred = want && items.find((el) => want.test(typeof el.className === "string" ? el.className : ""));
    if (preferred) return preferred;
    return strict && want ? null : items[0] || null;
  }

  // --- 3. keep the focused item in the middle ---
  let lastKeyRepeat = false;
  function center(el) {
    // The top bar stays where it is. Scrolling to it would move the page.
    if (el.getBoundingClientRect().top < NAV_BAR_BOTTOM) return;
    // While an arrow is held, jump. Smooth scrolling would fall behind.
    el.scrollIntoView({ block: "center", inline: "center", behavior: lastKeyRepeat ? "auto" : "smooth" });
  }

  // --- 1. remember focus per page ---
  const saved = {}; // address -> identity of the last focused item there
  let lastEl = null, lastBox = null; // the last focused item, for when focus is lost
  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!visible(el)) return;
    if (el.matches(SEARCH) || el.closest(SEARCH)) return; // search is not a place to come back to
    // Stremio focuses the page's tab in the top bar by itself when the page
    // changes. That is not "your place", so the top bar is never saved.
    if (!inNavBar(el)) saved[location.hash] = identity(el);
    lastEl = el;
    lastBox = el.getBoundingClientRect();
    center(el);
  }, true);

  // The item nearest to where focus was, in the direction of the key.
  // Used when a row loads late and Stremio's own move lands on nothing.
  function nearest(key) {
    if (!lastBox) return firstItem();
    // measure it again if it is still there: it may have scrolled since
    if (lastEl && lastEl.isConnected) { const r = lastEl.getBoundingClientRect(); if (r.width > 0) lastBox = r; }
    const cx = lastBox.left + lastBox.width / 2, cy = lastBox.top + lastBox.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of document.querySelectorAll("a, button, input, select, [tabindex]")) {
      if (!focusable(el) || inNavBar(el)) continue;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      // only items on the side of the key; the cross distance costs more
      const ahead = { ArrowDown: dy, ArrowUp: -dy, ArrowRight: dx, ArrowLeft: -dx }[key];
      if (ahead === undefined || ahead <= 0) continue;
      const side = key === "ArrowDown" || key === "ArrowUp" ? Math.abs(dx) : Math.abs(dy);
      const score = ahead + side * 2;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    return best || firstItem();
  }

  // --- 2. a page change: restore after Back, otherwise never leave focus on nothing ---
  let backPressedAt = 0;
  let settleTimer = null;
  // Focus an item for a new page. Stremio may focus the page's tab in the top
  // bar a moment later, so check again and take focus back.
  function settle(el, route, why) {
    el.focus({ preventScroll: true });
    center(el);
    log(why + " " + identity(el).label);
    setTimeout(() => {
      const now = document.activeElement;
      if (location.hash === route && el.isConnected && (!visible(now) || inNavBar(now))) el.focus({ preventScroll: true });
    }, 400);
  }

  function onPageChange() {
    clearTimeout(settleTimer);
    const route = location.hash;
    const restore = Date.now() - backPressedAt < 2000 && saved[route];
    const want = preferredFor(route);
    // The last item belongs to the old page. Lost-focus moves must not aim
    // from it.
    lastEl = lastBox = null;
    let tries = 0;
    // Pages load their items a bit later, so keep looking for about 3 s.
    (function attempt() {
      if (location.hash !== route) return; // moved on already
      tries++;
      const now = document.activeElement;
      if (restore) {
        const el = find(saved[route]);
        if (el) return settle(el, route, "restored");
      } else {
        // Stremio (or dx.bi) already focused the right kind of item
        const nowClass = now && typeof now.className === "string" ? now.className : "";
        if (visible(now) && !inNavBar(now) && (!want || want.test(nowClass))) return;
        const el = firstItem(true);
        if (el) return settle(el, route, "first item");
      }
      if (tries < 30) { settleTimer = setTimeout(attempt, 100); return; }
      // Time is up. Use any first item if focus is on nothing or the top bar.
      if (!visible(document.activeElement) || inNavBar(document.activeElement)) {
        const el = firstItem(false);
        if (el) settle(el, route, "first item (fallback)");
      }
    })();
  }
  window.addEventListener("hashchange", onPageChange);

  window.addEventListener("keydown", (e) => {
    lastKeyRepeat = e.repeat;
    if (BACK_KEYS.includes(e.key) || e.keyCode === 166) backPressedAt = Date.now();
    if (!ARROWS.includes(e.key)) return;
    // Focus on nothing at the start of a page: the first arrow press only
    // picks a starting point.
    if (!visible(document.activeElement)) {
      const el = lastBox ? nearest(e.key) : firstItem();
      if (el) {
        e.preventDefault();
        e.stopPropagation();
        el.focus({ preventScroll: true });
        center(el);
        log("focus was on nothing, now " + identity(el).label);
      }
      return;
    }
    // Stremio's own move can land on nothing, for example when the next row
    // is still loading. Check just after it, and step to the nearest item.
    const key = e.key;
    setTimeout(() => {
      if (visible(document.activeElement)) return;
      const el = nearest(key);
      if (el) { el.focus({ preventScroll: true }); center(el); log("lost focus, now " + identity(el).label); }
    }, 80);
  }, true);

  // --- 5. arrows skip the open search text box ---
  // Out of the tab order, Stremio's arrow navigation does not stop on it.
  // focus() from the Search key still works on it.
  function hideSearch() {
    for (const el of document.querySelectorAll(SEARCH)) {
      if (el.tagName === "INPUT" && el.tabIndex >= 0) el.tabIndex = -1;
    }
  }
  new MutationObserver(hideSearch).observe(document.documentElement, { childList: true, subtree: true });
  hideSearch();

  log("running v0.4");
})();
