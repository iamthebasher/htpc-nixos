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

  // Send a login to Stremio's core and wait for the answer: true when it
  // worked, false when it failed. The core sends a "UserAuthenticated" event,
  // or an "Error" event whose source is "UserAuthenticated" (the same error
  // Stremio shows as a message). If those events cannot be heard, check the
  // account every 0.5 s instead, for up to 15 s.
  function authenticate(args, done) {
    return new Promise((resolve) => {
      const t = window.core;
      let over = false;
      const finish = (ok) => {
        if (over) return;
        over = true;
        if (t && t.off) t.off("CoreEvent", onEvent);
        resolve(ok);
      };
      const onEvent = (e) => {
        if (!e) return;
        if (e.event === "UserAuthenticated") finish(true);
        else if (e.event === "Error" && e.args && e.args.source && e.args.source.event === "UserAuthenticated") finish(false);
      };
      if (t && t.on) t.on("CoreEvent", onEvent); else log("no core events, checking every 0.5 s");
      t.dispatch({ action: "Ctx", args: { action: "Authenticate", args } });
      (async () => {
        for (let i = 0; i < 30 && !over; i++) {
          await new Promise((r) => setTimeout(r, 500));
          const c = await ctx(), auth = c && c.profile && c.profile.auth;
          if (auth && done(auth)) return finish(true);
        }
        finish(false);
      })();
    });
  }

  // --- 2. switch ---
  let switching = false;
  async function switchTo(account) {
    if (switching || account.id === current) return;
    switching = true;
    log("switching");
    const ok = await authenticate({ type: "LoginWithToken", token: account.key }, (auth) => auth.user._id === account.id);
    switching = false;
    if (ok) {
      await remember();
      location.hash = "#/";
      log("switched");
      return;
    }
    // The key no longer works (for example, that account logged out in
    // Settings). Forget it, and open the login form for that account.
    store(load().filter((a) => a.id !== account.id));
    log("switch failed, the saved key was dropped");
    const b = [...document.querySelectorAll(".phx-acct")].find(shown);
    if (b) { await open(b); showForm(account.email); }
  }

  // --- 4. log in to a new account ---
  // Stremio's own login page cannot be used: while someone is logged in, the
  // Stremio Web in the shell sends the login page straight back home
  // (withProtectedRoutes.js). So send the same login that page sends. The
  // password goes to Stremio's core only. It is never saved or logged, and
  // the box is emptied once it is sent.
  let loggingIn = false;
  async function login(email, password, status) {
    if (loggingIn || !email || !password) return;
    loggingIn = true;
    status.textContent = "Logging in…";
    log("logging in");
    const ok = await authenticate({ type: "Login", email, password, facebook: false },
      (auth) => String(auth.user.email).toLowerCase() === email.toLowerCase());
    loggingIn = false;
    if (ok) {
      await remember();
      close();
      location.hash = "#/";
      log("logged in");
      return;
    }
    status.textContent = "Login failed";
    log("login failed");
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
    .phx-acct-line { height: 1px; margin: calc(4 * var(--u, 1px)) 0; background: rgba(255,255,255,.1); }
    /* Ink-well text boxes: flat when empty, lifted with text in them. */
    .phx-acct-field {
      height: calc(52 * var(--u, 1px)); padding: 0 calc(16 * var(--u, 1px)) !important; border: 0 !important;
      border-radius: calc(10 * var(--u, 1px)); background: #0c0c0e !important; color: #fff !important;
      font-size: calc(24 * var(--u, 1px)) !important; box-shadow: none;
    }
    .phx-acct-field:not(:placeholder-shown) { box-shadow: var(--phx-lift); }
    .phx-acct-field::placeholder { color: var(--phx-dim, #8a8a90); }
    .phx-acct-login {
      height: calc(52 * var(--u, 1px)); border-radius: calc(8 * var(--u, 1px)); cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      background: #f2f2f2; color: #141416; font-size: calc(24 * var(--u, 1px)) !important;
    }
    .phx-acct-login:focus { outline-offset: 3px !important; }
    .phx-acct-status:empty { display: none; }
    .phx-acct-status { padding: 0 calc(16 * var(--u, 1px)); color: var(--phx-dim, #8a8a90); font-size: calc(21 * var(--u, 1px)) !important; }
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
    menu.append(item("phx-acct-item add", "Add account", () => showForm(""), icon(PLUS)));
    menu.addEventListener("keydown", (e) => {
      const items = [...menu.querySelectorAll(".phx-acct-item, .phx-acct-field, .phx-acct-login")];
      const at = items.indexOf(document.activeElement);
      const typing = document.activeElement && document.activeElement.tagName === "INPUT";
      if (e.key === "Escape") close();
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const to = items[at + (e.key === "ArrowDown" ? 1 : -1)];
        if (to) to.focus({ preventScroll: true });
      } else if (typing) {
        // In a text box, keys are typing. Stremio must not take them as
        // shortcuts (for example the number keys switch pages).
        e.stopPropagation();
        return;
      } else if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      e.stopPropagation();
    });
    menu.addEventListener("focusout", (e) => { if (menu && !menu.contains(e.relatedTarget)) setTimeout(() => { if (menu && !menu.contains(document.activeElement)) close(); }, 0); });
    document.body.append(menu);
    (menu.querySelector(".sel") || menu.firstChild).focus({ preventScroll: true });
  }

  // "+" turns into the login form: Email, Password and Log in.
  function showForm(email) {
    if (!menu) return;
    const add = menu.querySelector(".phx-acct-item.add");
    if (!add) return menu.querySelector(".phx-acct-field").focus();
    const field = (type, label, auto) => {
      const el = document.createElement("input");
      el.className = "phx-acct-field";
      el.type = type;
      el.placeholder = label;
      el.setAttribute("aria-label", label);
      el.autocomplete = auto;
      el.spellcheck = false;
      return el;
    };
    const mail = field("email", "Email", "off"), pass = field("password", "Password", "off");
    mail.value = email || "";
    const status = document.createElement("div");
    status.className = "phx-acct-status";
    const send = () => {
      const p = pass.value;
      pass.value = "";
      login(mail.value.trim(), p, status);
    };
    const go = item("phx-acct-login", "Log in", send);
    go.textContent = "Log in";
    // OK in Email goes to Password. OK in Password logs in.
    mail.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); pass.focus(); } });
    pass.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); send(); } });
    const line = document.createElement("div");
    line.className = "phx-acct-line";
    add.replaceWith(line, mail, pass, go, status);
    (email ? pass : mail).focus({ preventScroll: true });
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
  // RemoteKeys sends Back as an Escape to the focused element. After Back
  // has left a text box, that is the page, not the menu.
  document.addEventListener("keydown", (e) => { if (menu && e.key === "Escape") close(); });
  setInterval(remember, 10000);
  remember();
  log("running v0.1");
})();
