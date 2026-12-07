/**
 * @name Phosphor
 * @description Home, title pages and the stream picker in the Phosphor layout. Needs the Phosphor theme.
 * @version 0.4.0
 * @author asher
 */
// What this plugin does:
// 1. Home: draws two rows, "Continue watching" and "Library". The art behind
//    them is the focused title. It never shows popular titles.
// 2. Title pages: draws the title, facts, credits and buttons over the art.
// 3. Streams: sorts Stremio's own stream links into quality tabs. No source
//    is removed. A source with no known quality goes to "Other".
// Stremio keeps control of the data, the links and the playback. All data
// comes from window.core, which is Stremio's own state.
// Never log stream links or addon addresses: they can contain a debrid token.
(function () {
  const log = (m) => console.log("[Plugin] [Phosphor] " + m);
  const shown = (el) => el.getClientRects().length > 0;
  // Stremio keeps old pages in the DOM but hides them. Use the visible one.
  const find = (sel, root) => [...(root || document).querySelectorAll(sel)].find(shown);
  const state = async (name) => { try { return await window.core.getState(name); } catch { return null; } };

  // h("div", {class: "x"}, child, ...) makes an element. Text goes in as
  // text, never as HTML, because names come from addons.
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
    }
    el.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
    return el;
  }
  // A button that works with a mouse click and with OK on the remote.
  function button(cls, label, act, ...kids) {
    return h("div", { class: cls, tabindex: 0, role: "button", "aria-label": label, onclick: act,
      onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); act(e); } } }, ...kids);
  }
  const ICON = { play: "M7 4v16l13-8z", plus: "M12 5v14M5 12h14", tick: "m5 12 5 5 9-10", heart: "M12 20C5 15 3 11.5 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 11.5 19 15 12 20z" };
  function icon(name) {
    const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    svg.setAttribute("viewBox", "0 0 24 24"); p.setAttribute("d", ICON[name]); svg.append(p);
    return svg;
  }
  const css = (url) => 'url("' + String(url).replace(/["\\\n]/g, encodeURIComponent) + '")';
  const isImdb = (id) => /^tt\d+$/.test(id);
  const art = (kind, id) => "https://images.metahub.space/" + kind + "/medium/" + id + "/img";

  // The title's own wide art, with its poster under it in case there is none.
  const wideArt = (item) => [isImdb(item._id) && css(art("background", item._id)), item.poster && css(item.poster)].filter(Boolean).join(", ");

  // --- title details (score, credits, description) ---
  // Library items have only a name and a poster. Ask Cinemeta once for each
  // title, and keep the answer for a week.
  const WEEK = 7 * 24 * 3600 * 1000, KEY = "phosphor-meta";
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const pending = {};
  function details(type, id) {
    if (!isImdb(id)) return Promise.resolve(null);
    const hit = cache[id];
    if (hit && Date.now() - hit.at < WEEK) return Promise.resolve(hit);
    return pending[id] || (pending[id] = fetch("https://v3-cinemeta.strem.io/meta/" + type + "/" + id + ".json")
      .then((r) => r.json()).then(({ meta }) => {
        const few = (v) => (Array.isArray(v) ? v : v ? [v] : []).slice(0, 3).join(", ");
        const d = { at: Date.now(), year: String(meta.releaseInfo || "").slice(0, 4), runtime: parseInt(meta.runtime, 10) || 0,
          score: meta.imdbRating || "", text: meta.description || "", director: few(meta.director), writer: few(meta.writer), cast: few(meta.cast) };
        cache[id] = d;
        try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch {}
        return d;
      }).catch(() => null).finally(() => { delete pending[id]; }));
  }

  // Some logos are black and disappear on dark art. Measure the logo, and
  // use the name as text if it is too dark or does not load.
  const logos = {};
  function logoOk(url) {
    return logos[url] || (logos[url] = new Promise((done) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onerror = () => done(false);
      img.onload = () => {
        try {
          const c = document.createElement("canvas"); c.width = 64; c.height = 32;
          const g = c.getContext("2d"); g.drawImage(img, 0, 0, 64, 32);
          const d = g.getImageData(0, 0, 64, 32).data;
          let sum = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; }
          done(n > 0 && sum / n > 50);
        } catch { done(true); } // not allowed to read it: trust it
      };
      img.src = url;
    }));
  }
  // Put the logo in a box that already shows the name as text.
  async function useLogo(box, url, name) {
    if (url && await logoOk(url)) box.replaceChildren(h("img", { class: "phx-logo", src: url, alt: name }));
  }

  function time(min) { return min >= 60 ? Math.floor(min / 60) + " h" + (min % 60 ? " " + (min % 60) + " min" : "") : min + " min"; }
  function credits(d) {
    const rows = [];
    if (d.director) rows.push("Director", d.director); else if (d.writer) rows.push("Writer", d.writer);
    if (d.cast) rows.push("Cast", d.cast);
    return rows.length ? h("div", { class: "phx-cred" }, rows.map((t) => h("span", {}, t))) : null;
  }
  const facts = (list) => h("div", { class: "phx-facts" }, list.filter(Boolean).join(" · "));

  // --- 1. home ---
  let homeKey = "", libraryAsked = false;
  async function drawHome() {
    const page = find('[class*="board-content-container"]');
    if (!page) { libraryAsked = false; return; }
    if (!libraryAsked) {
      libraryAsked = true;
      // Stremio loads the library only on its own page, so ask for it here.
      window.core.dispatch({ action: "Load", args: { model: "LibraryWithFilters", args: { request: { type: null, sort: "lastwatched", page: 1 } } } }, "library");
    }
    const [cw, lib] = await Promise.all([state("continue_watching_preview"), state("library")]);
    const watching = (cw && cw.items) || [], library = ((lib && lib.catalog) || []).slice(0, 30);
    // With nothing to show, leave Stremio's own board as it is.
    page.classList.toggle("phx-has-home", watching.length + library.length > 0);
    const key = JSON.stringify([watching, library].map((l) => l.map((i) => [i._id, i.progress])));
    let root = page.querySelector("#phx-home");
    if (root && key === homeKey) return;
    homeKey = key;
    const hadFocus = root && root.contains(document.activeElement) ? document.activeElement.getAttribute("href") : null;
    if (root) root.remove();
    if (!watching.length && !library.length) return;
    const bg = h("div", { class: "phx-bg" }), info = h("div", { class: "phx-info" });
    const card = (item, wide) => {
      const links = item.deepLinks || {}, id = item._id;
      const score = h("span", { class: "phx-score" });
      const el = h("a", { class: "phx-card " + (wide ? "phx-wide" : "phx-poster"), tabindex: 0, title: item.name,
        href: (wide && links.metaDetailsStreams) || links.metaDetailsVideos || links.metaDetailsStreams || "#/",
        onfocus: () => feature(item, bg, info, wide) });
      el.style.backgroundImage = wide ? wideArt(item) : css(item.poster || "");
      if (wide) {
        const name = h("div", {}, h("div", { class: "phx-name" }, item.name));
        el.append(name);
        if (isImdb(id)) useLogo(name, art("logo", id), item.name);
        if (item.progress > 0) { const i = h("i"); i.style.width = Math.min(100, Math.round(progress(item) * 100)) + "%"; el.append(h("div", { class: "phx-bar" }, i)); }
      }
      el.append(score);
      details(item.type, id).then((d) => { if (d) score.textContent = d.score; });
      return el;
    };
    const row = (name, items, wide) => items.length ? h("section", {}, h("h2", {}, name), h("div", { class: "phx-row" }, items.map((i) => card(i, wide)))) : null;
    root = h("div", { id: "phx-home" }, bg, h("div", { class: "phx-shade" }), info,
      // One row only (2026-12-06): the Library row is gone. The library
      // still gives the art when nothing is being watched.
      h("div", { class: "phx-rows" }, row("Continue watching", watching, true)));
    page.prepend(root);
    feature(watching[0] || library[0], bg, info, watching.length > 0);
    if (hadFocus) { const again = [...root.querySelectorAll("a")].find((a) => a.getAttribute("href") === hadFocus); if (again) again.focus({ preventScroll: true }); }
    log("home: " + watching.length + " watching, " + library.length + " library");
  }
  // Stremio gives progress as 0 to 1 or 0 to 100, by version.
  const progress = (item) => (item.progress > 1 ? item.progress / 100 : item.progress || 0);
  let featured = null;
  async function feature(item, bg, info, resume) {
    featured = item;
    const id = item._id;
    bg.style.backgroundImage = wideArt(item);
    const d = (await details(item.type, id)) || {};
    if (featured !== item) return; // focus moved on
    const ep = /%3A(\d+)%3A(\d+)$/i.exec((item.deepLinks && item.deepLinks.metaDetailsStreams) || "");
    const left = resume && d.runtime && progress(item) ? time(Math.max(1, Math.round(d.runtime * (1 - progress(item))))) + " left" : d.runtime && item.type === "movie" ? time(d.runtime) : "";
    const title = h("div", {}, h("h1", {}, item.name));
    info.replaceChildren(title, facts([d.year, resume && ep && "Season " + ep[1] + ", episode " + ep[2], left, d.score && "IMDb " + d.score]),
      h("div", { class: "phx-desc" }, d.text || ""), credits(d) || "");
    if (isImdb(id)) useLogo(title, art("logo", id), item.name);
  }

  // --- 2. title pages ---
  let titleKey = "", startedFor = "";
  const linkNames = (meta, cat) => (meta.links || []).filter((l) => cat.test(l.category || "")).map((l) => l.name);
  async function drawTitle() {
    const page = find('[class*="details-"]');
    if (!page) { titleKey = startedFor = ""; return; }
    const s = await state("meta_details");
    const meta = s && s.metaItem && s.metaItem.content && s.metaItem.content.type === "Ready" && s.metaItem.content.content;
    if (!meta) return;
    // Just after a page change, the state can still hold the last title or
    // episode. Wait until it agrees with the address.
    const [, wantId, wantVideo] = /^#\/detail\/[^/]+\/([^/?]+)(?:\/([^/?]+))?/.exec(location.hash) || [];
    const sel = s.selected || {};
    const same = (path, want) => !want || !path || path.id === decodeURIComponent(want);
    if (!same(sel.metaPath, wantId) || !same(sel.streamPath, wantVideo)) { setTimeout(soon, 150); return; }
    const film = !(meta.videos && meta.videos.length);
    page.classList.add("phx-title");
    page.classList.toggle("phx-film", film);
    const item = s.libraryItem;
    const key = JSON.stringify([meta.id, meta.inLibrary, item && item.state && item.state.video_id, s.ratingInfo, location.hash]);
    let hero = page.querySelector("#phx-hero");
    if (!hero || key !== titleKey) {
      titleKey = key;
      const focusAt = hero ? [...hero.querySelectorAll("[tabindex]")].indexOf(document.activeElement) : -1;
      const title = h("div", {}, h("h1", {}, meta.name));
      const seasons = new Set((meta.videos || []).map((v) => v.season).filter((n) => n > 0)).size;
      const few = (re, n = 3) => linkNames(meta, re).slice(0, n).join(", ");
      const score = linkNames(meta, /imdb/i)[0];
      const run = parseInt(meta.runtime, 10);
      const next = !film && resumeVideo(meta, item);
      const acts = h("div", { class: "phx-acts" });
      if (film) acts.append(button("phx-btn pri phx-start", "Play", () => pick(page, true), icon("play"), "Play"));
      else if (next && next.deepLinks && next.deepLinks.metaDetailsStreams) {
        acts.append(h("a", { class: "phx-btn pri", tabindex: 0, href: next.deepLinks.metaDetailsStreams }, icon("play"),
          (item && item.state && item.state.video_id === next.id ? "Resume" : "Play") + " episode " + next.episode));
      }
      // These buttons press Stremio's own buttons, so Stremio does the saving.
      const press = (re) => () => { const b = [...page.querySelectorAll('[class*="toggle-button"]')].find((x) => re.test(x.getAttribute("aria-label") || "")); if (b) b.click(); else log("no Stremio button for " + re); };
      acts.append(button("phx-btn" + (meta.inLibrary ? " sel" : ""), "Library", press(/library/i), icon(meta.inLibrary ? "tick" : "plus")));
      const love = [...page.querySelectorAll('[class*="toggle-button"]')].find((x) => /love/i.test(x.getAttribute("aria-label") || ""));
      if (love) acts.append(button("phx-btn" + (love.getAttribute("aria-pressed") === "true" ? " on" : ""), "Favourite", press(/love/i), icon("heart")));
      const fresh = h("div", { id: "phx-hero" }, h("div", { class: "phx-shade" }), h("div", { class: "phx-info" }, title,
        facts([String(meta.releaseInfo || "").slice(0, 4), film ? run && time(run) : seasons + (seasons === 1 ? " season" : " seasons"), few(/genre/i, 2), score && "IMDb " + score]),
        h("div", { class: "phx-desc" }, meta.description || ""),
        credits({ director: few(/director/i), writer: few(/writer/i), cast: few(/cast/i) }), acts));
      if (hero) hero.replaceWith(fresh); else { const c = page.querySelector('[class*="content-"]'); (c || page).before(fresh); }
      if (focusAt >= 0) { const b = fresh.querySelectorAll("[tabindex]")[focusAt]; if (b) b.focus({ preventScroll: true }); }
      if (meta.logo) useLogo(title, meta.logo, meta.name);
    }
    if (film && startedFor !== location.hash) {
      startedFor = location.hash;
      page.classList.remove("phx-pick");
      const b = page.querySelector(".phx-start");
      if (b) b.focus({ preventScroll: true });
    }
    const panel = find('section[class*="streams"], section[class*="panel"]', page);
    if (!panel) return;
    if (/streams/.test(panel.className)) drawStreams(page, panel, meta, s); else drawSeasons(panel, meta);
  }
  function resumeVideo(meta, item) {
    const vids = meta.videos || [];
    return vids.find((v) => item && item.state && v.id === item.state.video_id) || vids.find((v) => v.season > 0 && !v.watched) || vids[0];
  }
  // A film has no episodes. Play shows the stream strip; Back hides it.
  function pick(page, on) {
    page.classList.toggle("phx-pick", on);
    if (on) { const a = [...page.querySelectorAll('[class*="stream-"][tabindex]')].find(shown); if (a) a.focus({ preventScroll: true }); }
    else { const b = page.querySelector(".phx-btn.pri"); if (b) b.focus({ preventScroll: true }); }
  }
  // RemoteKeys calls this before it goes back. true means "handled here".
  window.phosphorBack = () => { const p = find(".phx-film.phx-pick"); if (!p) return false; pick(p, false); return true; };

  function head(panel) {
    return panel.querySelector(":scope > .phx-head") || panel.insertBefore(h("div", { class: "phx-head" }), panel.firstChild);
  }
  function drawSeasons(panel, meta) {
    const now = panel.querySelector('[class*="seasons-"] [class*="text-"]');
    const all = [...new Set((meta.videos || []).map((v) => v.season))].sort((a, b) => (a || 1e9) - (b || 1e9)); // specials (0) last
    const label = (n) => (n ? "Season " + n : "Specials");
    const open = now && /\d+/.test(now.textContent) ? Number(now.textContent.match(/\d+/)[0]) : now ? 0 : all[0];
    const box = head(panel), key = all.join() + "|" + open;
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    const base = location.hash.split("?")[0];
    // One season: only its name. It cannot take focus, so Up goes to the buttons.
    if (all.length === 1) { box.replaceChildren(h("div", { class: "phx-tabs" }, h("div", { class: "phx-tab phx-only" }, label(all[0])))); return; }
    box.replaceChildren(h("div", { class: "phx-tabs" }, all.map((n) => button("phx-tab" + (n === open ? " on" : ""), label(n), () => { location.replace(base + "?season=" + n); }, label(n)))));
  }

  // --- 3. the stream picker ---
  const ORDER = ["4K HDR", "4K SDR", "1080p", "720p", "Other"];
  function read(text) {
    const has = (re) => re.test(text);
    const size = /(\d+(?:[.,]\d+)?)\s*(GB|GiB|MB|MiB)\b/i.exec(text);
    const dv = has(/\bDV\b|dolby.?vision|\bdovi\b/i), hdr10p = has(/HDR10(\+|P\b|Plus)/i), hdr = dv || has(/HDR/i);
    const group = has(/\b(2160p?|4K|UHD)\b/i) ? (hdr ? "4K HDR" : "4K SDR") : has(/\b1080[pi]?\b/i) ? "1080p" : has(/\b720p?\b/i) ? "720p" : "Other";
    const sound = has(/atmos/i) ? "Atmos" : (/\b([57]\.1)\b/.exec(text) || [])[1];
    const from = (/\b(remux|blu-?ray|bdrip|brrip|web-?dl|web-?rip|hdtv|dvdrip|\bweb\b|\bcam\b)/i.exec(text) || [])[1];
    return { group, size: size ? size[1].replace(",", ".") + " " + size[2].replace("i", "").toUpperCase() : "",
      look: [dv ? "Dolby Vision" : hdr10p ? "HDR10+" : hdr ? "HDR" : "", sound].filter(Boolean).join(", "), from: from || "" };
  }
  let openTab = null, tabFor = "";
  function drawStreams(page, panel, meta, s) {
    if (tabFor !== location.hash) { tabFor = location.hash; openTab = null; }
    const links = [...panel.querySelectorAll('[class*="stream-"][tabindex]')];
    const count = {};
    for (const a of links) {
      const text = [...a.children].filter((c) => !c.classList.contains("phx-src")).map((c) => c.textContent).join(" \n ");
      if (a.phxText !== text || !a.querySelector(":scope > .phx-src")) {
        // Read again if Stremio reused this element for another source.
        a.phxText = text;
        a.phxInfo = read(text);
        const old = a.querySelector(":scope > .phx-src"), i = a.phxInfo;
        if (old) old.remove();
        const part = (stem) => { const e = a.querySelector('[class*="' + stem + '-"]'); return e ? e.textContent.trim() : ""; };
        const name = part("name"), desc = part("description");
        // A source with no size shows its own name, so it is never blank.
        a.append(h("div", { class: "phx-src" }, h("b", {}, i.size || name || "Source"),
          h("div", {}, h("span", {}, i.look || (i.size ? "" : desc) || " "), h("span", { class: "phx-dim" }, i.from || (i.size ? name : "") || " "))));
      }
      count[a.phxInfo.group] = (count[a.phxInfo.group] || 0) + 1;
    }
    const tabs = ORDER.filter((g) => count[g]);
    const now = tabs.includes(openTab) ? openTab : tabs[0];
    for (const a of links) a.classList.toggle("phx-off", a.phxInfo.group !== now);
    const vid = s.selected && s.selected.streamPath && s.selected.streamPath.id;
    const ep = (meta.videos || []).find((v) => v.id === vid);
    const list = panel.querySelector('[class*="groups-"]');
    // Stremio can keep this list when the episode changes, so set the picture
    // again each time. No picture is better than the wrong one.
    if (list) {
      let still = list.querySelector(":scope > .phx-still");
      const url = (ep && ep.thumbnail) || "";
      if (!url) { if (still) still.remove(); }
      else {
        if (!still) { still = h("div", { class: "phx-still" }); list.prepend(still); }
        if (still.dataset.url !== url) { still.dataset.url = url; still.style.backgroundImage = css(url); }
      }
    }
    const box = head(panel), key = vid + "|" + now + "|" + JSON.stringify(count);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    const at = [...box.querySelectorAll(".phx-tab")].find((t) => t === document.activeElement);
    const focusOn = at && at.getAttribute("aria-label");
    box.replaceChildren(ep ? h("div", { class: "phx-ep" }, ep.episode + ". " + (ep.title || ep.name || "")) : "",
      tabs.length ? h("div", { class: "phx-tabs" }, tabs.map((g) => button("phx-tab" + (g === now ? " on" : ""), g, () => { openTab = g; drawStreams(page, panel, meta, s); if (list) list.scrollLeft = 0; }, g + " ", h("small", {}, String(count[g]))))) : "");
    if (focusOn) { const t = [...box.querySelectorAll(".phx-tab")].find((x) => x.getAttribute("aria-label") === focusOn); if (t) t.focus({ preventScroll: true }); }
  }

  // --- 4. arrow keys ---
  // Stremio's own arrow navigation scrolls a long row a little instead of
  // moving to the next item. Home and the title pages are plain rows, so move
  // here: Left and Right in the row, Up and Down between rows.
  const list = (root, sel) => (root ? [...root.querySelectorAll(sel)].filter((e) => shown(e) && getComputedStyle(e).visibility !== "hidden") : []);
  // The search button, the tabs and the account button (Accounts plugin),
  // from left to right.
  function navRow() {
    const bar = find('[class*="main-nav-bars-container"]');
    return [...list(bar, 'div[class*="search-input"]').slice(0, 1), ...list(bar, '[class*="vertical-nav-bar"] > a'), ...list(bar, ".phx-acct")];
  }
  function rows() {
    const title = find(".phx-title"), home = find("#phx-home");
    if (title) {
      return [list(title, ".phx-acts > [tabindex]"), list(title, ".phx-head .phx-tab[tabindex]"),
        list(title, 'section [class*="video-"][tabindex], section [class*="stream-"][tabindex]')].filter((r) => r.length);
    }
    if (home) {
      return [navRow(), ...[...home.querySelectorAll(".phx-row")].map((r) => list(r, ".phx-card"))].filter((r) => r.length);
    }
    if (isGrid()) {
      const grid = gridRows();
      return grid.length ? grid : null;
    }
    return null;
  }
  // Library and Discover are a grid of titles. Stremio's own Up only scrolls
  // there, so the grid is ours too. Items with a top within 20 px of each
  // other are one row.
  const isGrid = () => /^#\/(library|discover)/.test(location.hash);
  function gridRows() {
    const items = list(document, '[class*="meta-item-container"][tabindex], a[class*="meta-item"][tabindex]');
    const top = (e) => e.getBoundingClientRect().top;
    items.sort((a, b) => top(a) - top(b) || middle(a) - middle(b));
    const out = [];
    for (const e of items) {
      const last = out[out.length - 1];
      if (last && Math.abs(top(last[0]) - top(e)) < 20) last.push(e); else out.push([e]);
    }
    return out;
  }
  const middle = (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; };
  // Where to land in a row: the open tab, or else the item nearest to x.
  function land(row, x) {
    return row.find((e) => e.matches(".phx-tab.on, .selected")) || row.reduce((a, b) => (Math.abs(middle(b) - x) < Math.abs(middle(a) - x) ? b : a));
  }
  window.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!step || e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    if (document.querySelector('[class*="modal-container"], [role="dialog"]')) return;
    let all = rows();
    // In the grid, keys pressed outside it (filters, nav bar) stay with Stremio.
    const grid = isGrid() && !find(".phx-title");
    if (grid && !all.some((row) => row.includes(document.activeElement))) all = null;
    // On the other pages, Stremio moves the focus. Only Left and Right in the
    // nav bar are ours, so that they reach the search button.
    if (!all && step[1]) { const nav = navRow(); if (nav.includes(document.activeElement)) all = [nav]; }
    if (!all || !all.length) return;
    const el = document.activeElement, r = all.findIndex((row) => row.includes(el));
    let to;
    if (r < 0) to = start(all);
    else if (step[1]) to = all[r][all[r].indexOf(el) + step[1]];
    else if (all[r + step[0]]) to = land(all[r + step[0]], middle(el));
    // A key that leaves the grid (Up from the top row to the filters) stays
    // with Stremio.
    if (!to && grid) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!to) return;
    to.focus({ preventScroll: true });
    // RemoteFocus also does this. Do it here too, so that the plugin works alone.
    if (!to.closest("nav")) to.scrollIntoView({ block: "center", inline: "center", behavior: e.repeat ? "auto" : "smooth" });
  }, true);
  // The first item to focus: Play on a film, else the first card.
  function start(all) {
    return find(".phx-start") && !find(".phx-pick") ? find(".phx-start") : find("#phx-home") && !find(".phx-title") ? find(".phx-card") : all[all.length - 1][0];
  }

  // --- the search button on the Addons page ---
  // Stremio leaves the nav bar's search out on the Addons page, because that
  // page has its own search box (for addons). Add a button in the same place,
  // with the same class stems, so the theme draws it the same. It opens the
  // Search page, like the real one.
  function addSearch() {
    for (const bar of document.querySelectorAll('[class*="main-nav-bars-container"] > [class*="horizontal-nav-bar"]')) {
      if (bar.querySelector(':scope > [class*="search-bar-container"]')) continue;
      const go = () => { location.hash = "#/search"; };
      bar.append(h("div", { class: "search-bar-container phx-search" }, button("search-input", "Search", go)));
    }
  }

  // --- redraw when Stremio changes the page ---
  let timer = null, busy = false, again = false;
  async function draw() {
    if (busy) { again = true; return; }
    busy = true;
    try { if (window.core) { await drawHome(); await drawTitle(); } } catch (e) { log("draw failed: " + e.message); }
    busy = false;
    if (again) { again = false; soon(); }
  }
  function soon() { if (!timer) timer = setTimeout(() => { timer = null; addSearch(); draw(); }, 60); }
  new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-pressed"] });
  window.addEventListener("hashchange", soon);
  soon();
  log("running v0.4");
})();
