/**
 * @name Accounts
 * @description An account button in the top right corner. Switch between saved Stremio accounts without typing an email or password.
 * @version 0.1.0
 * @author asher
 */
// How it works:
// 1. Each time an account is logged in (once, the normal way), this plugin
//    saves its email and its login key in Stremio's local storage. Stremio
//    keeps its own login key there too.
// 2. A switch logs in with the saved key of the other account
//    (LoginWithToken). It does not log out first. Stremio's Logout deletes
//    the session on Stremio's server, and then the saved key stops working.
//    A login on top of a login keeps the old key valid.
// 3. "+" opens Stremio's own login form, to add an account.
// Stremio keeps the settings of each account (inactive_settings), so each one
// gets its own settings back after a switch.
// Never log the keys. Looks: Phosphor (the button is like the Settings button).
(function () {
  const log = (m) => console.log("[Plugin] [Accounts] " + m);
  const KEY = "phosphor-accounts"; // [{ id, email, key }], in the order added
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const store = (list) => localStorage.setItem(KEY, JSON.stringify(list));
  const ctx = async () => { try { return await window.core.getState("ctx"); } catch { return null; } };
  const shown = (el) => el.getClientRects().length > 0;

  // Names for the menu, put in by the Nix module (accountNames). Each key is
  // the SHA-256 of an email in lower case. "*" names every other account.
  const NAMES = {} /* @accountNames@ */;
  async function nameOf(email) {
    try {
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(email).toLowerCase()));
      const hex = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
      if (NAMES[hex]) return NAMES[hex];
    } catch {} // no crypto.subtle: fall back to "*" or the email
    return NAMES["*"] || email;
  }

  // --- 1. save the account that is logged in now ---
  let current = null; // its user id
  async function remember() {
    const c = await ctx();
    const auth = c && c.profile && c.profile.auth;
    current = auth ? auth.user._id : null;
    if (!auth) return;
    const list = load(), saved = list.find((a) => a.id === auth.user._id);
    if (saved && saved.key === auth.key && saved.email === auth.user.email) return;
    if (saved) { saved.key = auth.key; saved.email = auth.user.email; } else list.push({ id: auth.user._id, email: auth.user.email, key: auth.key });
    store(list);
    log("saved an account (" + list.length + " in all)");
  }

  // --- 2. switch ---
  let switching = false;
  async function switchTo(account) {
    if (switching || account.id === current) return;
    switching = true;
    log("switching");
    window.core.dispatch({ action: "Ctx", args: { action: "Authenticate", args: { type: "LoginWithToken", token: account.key } } });
    // Wait up to 15 s for the new account to be the one logged in.
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const c = await ctx(), auth = c && c.profile && c.profile.auth;
      if (auth && auth.user._id === account.id) {
        switching = false;
        await remember();
        location.hash = "#/";
        log("switched");
        return;
      }
    }
    // The key no longer works (for example, that account logged out in
    // Settings). Forget it, and open the login form for that account.
    switching = false;
    store(load().filter((a) => a.id !== account.id));
    log("switch failed, the saved key was dropped");
    location.hash = "#/intro?form=login";
  }

  // --- 3. the button and the drop-down ---
  const style = document.createElement("style");
  style.textContent = `
    .phx-acct {
      position: fixed; z-index: 22; top: calc(28 * var(--u, 1px)); right: calc(28 * var(--u, 1px));
      width: calc(72 * var(--u, 1px)); height: calc(64 * var(--u, 1px)); border-radius: calc(12 * var(--u, 1px));
      display: flex; align-items: center; justify-content: center; cursor: pointer;
      background: var(--phx-glass, rgba(0,0,0,.35)); backdrop-filter: blur(24px); overflow: visible !important;
    }
    .phx-acct:hover { background: var(--phx-lit, rgba(255,255,255,.1)); box-shadow: var(--phx-lift) !important; }
    .phx-acct svg, .phx-acct-menu svg {
      width: calc(30 * var(--u, 1px)); height: calc(30 * var(--u, 1px));
      fill: none; stroke: #fff; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round;
    }
    .phx-acct-menu {
      position: fixed; z-index: 23; top: calc(100 * var(--u, 1px)); right: calc(28 * var(--u, 1px));
      min-width: calc(360 * var(--u, 1px)); padding: calc(6 * var(--u, 1px)); border-radius: calc(12 * var(--u, 1px));
      display: flex; flex-direction: column; gap: calc(2 * var(--u, 1px));
      background: var(--phx-ink, #141416); box-shadow: var(--phx-menu) !important; overflow: visible !important;
    }
    .phx-acct-item {
      height: calc(52 * var(--u, 1px)); padding: 0 calc(16 * var(--u, 1px)); border-radius: calc(8 * var(--u, 1px));
      display: flex; align-items: center; gap: calc(12 * var(--u, 1px)); cursor: pointer;
      color: var(--phx-text, #d4d4d8); font-size: calc(24 * var(--u, 1px)) !important; white-space: nowrap;
    }
    .phx-acct-item:hover { background: var(--phx-lit, rgba(255,255,255,.1)); }
    .phx-acct-item.sel { color: #fff; box-shadow: var(--phx-sink) !important; }
    .phx-acct-item.sel:focus { box-shadow: var(--phx-sink), var(--phx-lift) !important; }
    .phx-acct-item.add { justify-content: center; }
  `;
  document.head.appendChild(style);

  const NS = "http://www.w3.org/2000/svg";
  function icon(paths) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    for (const [tag, attrs] of paths) {
      const p = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
      svg.append(p);
    }
    return svg;
  }
  const PERSON = [["circle", { cx: 12, cy: 8, r: 4 }], ["path", { d: "M4 21a8 8 0 0 1 16 0" }]];
  const PLUS = [["path", { d: "M12 5v14M5 12h14" }]];

  // A focusable item that works with a click and with OK on the remote.
  function item(cls, label, act, ...kids) {
    const el = document.createElement("div");
    el.className = cls;
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", label);
    el.append(...kids);
    el.addEventListener("click", act);
    el.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); act(e); } });
    return el;
  }

  let menu = null, opener = null;
  function close() {
    if (!menu) return;
    menu.remove();
    menu = null;
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  }
  async function open(button) {
    if (menu) return close();
    await remember();
    opener = button;
    // role="dialog": RemoteKeys sends Escape on Back, and Phosphor leaves the
    // arrow keys alone while it is open.
    menu = document.createElement("div");
    menu.className = "phx-acct-menu";
    menu.setAttribute("role", "dialog");
    for (const a of load()) {
      const name = await nameOf(a.email);
      const el = item("phx-acct-item" + (a.id === current ? " sel" : ""), name, () => { close(); switchTo(a); });
      el.textContent = name; // text, never HTML
      menu.append(el);
    }
    menu.append(item("phx-acct-item add", "Add account", () => { close(); location.hash = "#/intro?form=login"; }, icon(PLUS)));
    menu.addEventListener("keydown", (e) => {
      const items = [...menu.querySelectorAll(".phx-acct-item")];
      const at = items.indexOf(document.activeElement);
      if (e.key === "Escape") close();
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const to = items[at + (e.key === "ArrowDown" ? 1 : -1)];
        if (to) to.focus({ preventScroll: true });
      } else if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      e.stopPropagation();
    });
    menu.addEventListener("focusout", (e) => { if (menu && !menu.contains(e.relatedTarget)) setTimeout(() => { if (menu && !menu.contains(document.activeElement)) close(); }, 0); });
    document.body.append(menu);
    (menu.querySelector(".sel") || menu.firstChild).focus({ preventScroll: true });
  }

  // Stremio draws a nav bar for each page and keeps old pages in the DOM, so
  // add the button to each nav bar. It shows only where a nav bar shows (not
  // in the player or on the login page).
  function addButtons() {
    for (const bar of document.querySelectorAll('[class*="main-nav-bars-container"] > [class*="horizontal-nav-bar"]')) {
      if (bar.querySelector(":scope > .phx-acct")) continue;
      const b = item("phx-acct", "Accounts", () => open(b), icon(PERSON));
      bar.append(b);
    }
    if (menu && opener && !shown(opener)) close();
  }
  new MutationObserver(addButtons).observe(document.documentElement, { childList: true, subtree: true });
  addButtons();

  window.addEventListener("hashchange", () => { close(); remember(); });
  setInterval(remember, 10000);
  remember();
  log("running v0.1");
})();
