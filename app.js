/* The Daily Sparks — front-page logic.
   All preferences live in one namespaced localStorage key. */

(function () {
  "use strict";

  const STORE_KEY = "dailygames.v1";
  const LAUNCH_DATE = new Date(2026, 6, 9); // Vol. I, No. 1

  /* ---------------- state ---------------- */

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function loadState() {
    let s;
    try { s = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { s = {}; }
    s.favorites = Array.isArray(s.favorites) ? s.favorites : [];
    s.hidden = Array.isArray(s.hidden) ? s.hidden : [];
    s.played = s.played && typeof s.played === "object" ? s.played : {};
    s.theme = s.theme || "auto";
    // midnight reset
    if (s.played.date !== todayISO()) s.played = { date: todayISO(), ids: [] };
    if (!Array.isArray(s.played.ids)) s.played.ids = [];
    return s;
  }

  const state = loadState();
  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

  const isFav = (id) => state.favorites.includes(id);
  const isHidden = (id) => state.hidden.includes(id);
  const isPlayed = (id) => state.played.ids.includes(id);
  const byId = Object.fromEntries(GAMES.map((g) => [g.id, g]));

  function toggle(list, id) {
    const i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1); else list.push(id);
    save();
  }

  /* ---------------- theme ---------------- */

  function applyTheme() {
    if (state.theme === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", state.theme);
    const dark = state.theme === "dark" ||
      (state.theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.getElementById("edition-tag").textContent = dark ? "Evening Edition" : "Morning Edition";
  }

  document.getElementById("theme-toggle").addEventListener("click", () => {
    const dark = document.documentElement.getAttribute("data-theme") === "dark" ||
      (state.theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    state.theme = dark ? "light" : "dark";
    save();
    applyTheme();
  });

  /* ---------------- masthead dateline ---------------- */

  function renderDateline() {
    const now = new Date();
    document.getElementById("dateline-date").textContent = now.toLocaleDateString("en-US", {
      weekday: "long", year: "numeric", month: "long", day: "numeric",
    });
    const days = Math.max(1, Math.floor((now - LAUNCH_DATE) / 86400000) + 1);
    document.getElementById("dateline-vol").textContent = "Vol. I · No. " + days;
  }

  /* ---------------- opening games ---------------- */

  function markPlayed(id, on) {
    const played = isPlayed(id);
    if (on === undefined) on = !played;
    if (on && !played) state.played.ids.push(id);
    if (!on && played) state.played.ids.splice(state.played.ids.indexOf(id), 1);
    save();
    renderAll();
  }

  function openGame(game) {
    window.open(game.url, "_blank", "noopener");
    if (!isPlayed(game.id)) markPlayed(game.id, true);
    else renderAll();
  }

  /* ---------------- iframe player ---------------- */

  const player = document.getElementById("player");
  const frame = document.getElementById("player-frame");
  const loading = document.getElementById("player-loading");
  let loadTimer = null;

  function openPlayer(game) {
    document.getElementById("player-title").textContent = game.name;
    document.getElementById("player-newtab").href = game.url;
    loading.textContent = "Setting the type…";
    loading.hidden = false;
    player.hidden = false;
    document.body.style.overflow = "hidden";
    frame.src = game.url;

    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => {
      // load event hasn't fired — could be slow, could be refusing to be framed.
      // Never yank the game away; just offer the exit.
      loading.textContent = "Still setting the type… if nothing appears, use “Open in new tab” above.";
    }, 8000);

    frame.onload = () => {
      clearTimeout(loadTimer);
      loading.hidden = true;
      if (!isPlayed(game.id)) markPlayed(game.id, true);
    };
  }

  function closePlayer() {
    clearTimeout(loadTimer);
    frame.src = "about:blank";
    player.hidden = true;
    document.body.style.overflow = "";
  }

  document.getElementById("player-close").addEventListener("click", closePlayer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!player.hidden) closePlayer();
      else closeDrawer();
    }
  });

  /* ---------------- "Play today's paper" walkthrough ---------------- */

  let touring = false;
  let tourId = null; // id of the game currently teed up

  function rotationQueue() {
    return state.favorites.filter((id) => byId[id] && !isHidden(id) && !isPlayed(id));
  }

  function startTour() { touring = true; advanceTour(); }

  function advanceTour() {
    const queue = rotationQueue();
    // step past the current game even if it was skipped rather than played
    const idx = queue.indexOf(tourId);
    tourId = queue[idx >= 0 ? idx + 1 : 0] || null;
    if (!tourId) touring = false;
    renderAll();
    if (tourId) window.open(byId[tourId].url, "_blank", "noopener");
  }

  function renderTourBar() {
    const nowPlaying = document.getElementById("now-playing");
    const playBtn = document.getElementById("play-paper-btn");
    const complete = document.getElementById("edition-complete");
    const favs = state.favorites.filter((id) => byId[id] && !isHidden(id));
    const done = favs.filter(isPlayed).length;

    complete.hidden = !(favs.length > 0 && done === favs.length);
    nowPlaying.hidden = !(touring && tourId);
    playBtn.hidden = (touring && tourId) || !complete.hidden;
    if (touring && tourId) document.getElementById("np-name").textContent = byId[tourId].name;

    document.getElementById("rotation-progress").textContent =
      favs.length ? done + " of " + favs.length + " played today" : "";
  }

  document.getElementById("play-paper-btn").addEventListener("click", startTour);
  document.getElementById("np-done").addEventListener("click", () => {
    if (tourId) markPlayed(tourId, true);
    advanceTour();
  });
  document.getElementById("np-skip").addEventListener("click", advanceTour);
  document.getElementById("np-stop").addEventListener("click", () => {
    touring = false; tourId = null; renderAll();
  });

  /* ---------------- cards ---------------- */

  function makeCard(game) {
    const card = document.createElement("article");
    card.className = "card" + (isPlayed(game.id) ? " played" : "");

    const titleRow = document.createElement("div");
    titleRow.className = "card-title-row";

    const name = document.createElement("button");
    name.className = "card-name";
    name.textContent = game.name;
    name.title = "Play " + game.name + " (opens in a new tab)";
    name.addEventListener("click", () => openGame(game));
    titleRow.appendChild(name);

    if (game.badge) {
      const badge = document.createElement("span");
      badge.className = "card-badge";
      badge.textContent = game.badge;
      titleRow.appendChild(badge);
    }
    card.appendChild(titleRow);

    const tag = document.createElement("p");
    tag.className = "card-tagline";
    tag.textContent = game.tagline;
    card.appendChild(tag);

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const star = document.createElement("button");
    star.className = "icon-btn" + (isFav(game.id) ? " starred" : "");
    star.textContent = isFav(game.id) ? "★" : "☆";
    star.title = isFav(game.id) ? "Remove from rotation" : "Add to My Daily Rotation";
    star.addEventListener("click", () => { toggle(state.favorites, game.id); renderAll(); });
    actions.appendChild(star);

    const check = document.createElement("button");
    check.className = "icon-btn" + (isPlayed(game.id) ? " checked" : "");
    check.textContent = "✓";
    check.title = isPlayed(game.id) ? "Mark unplayed" : "Mark played";
    check.addEventListener("click", () => markPlayed(game.id));
    actions.appendChild(check);

    if (game.embed) {
      const here = document.createElement("button");
      here.className = "icon-btn";
      here.textContent = "⊞";
      here.title = "Play right here";
      here.addEventListener("click", () => openPlayer(game));
      actions.appendChild(here);
    }

    const hint = document.createElement("span");
    hint.className = "card-open-hint";
    hint.textContent = "↗";
    hint.title = "Opens in a new tab";
    actions.appendChild(hint);

    card.appendChild(actions);

    const hide = document.createElement("button");
    hide.className = "icon-btn hide-btn";
    hide.textContent = "✕";
    hide.title = "Hide this game (restore from settings)";
    hide.addEventListener("click", () => { toggle(state.hidden, game.id); renderAll(); });
    card.appendChild(hide);

    return card;
  }

  /* ---------------- page render ---------------- */

  function renderRotation() {
    const section = document.getElementById("rotation-section");
    const grid = document.getElementById("rotation-grid");
    const hintP = document.getElementById("rotation-hint");
    const favs = state.favorites.filter((id) => byId[id] && !isHidden(id));

    section.hidden = favs.length === 0;
    hintP.hidden = favs.length !== 0;
    grid.innerHTML = "";
    favs.forEach((id) => grid.appendChild(makeCard(byId[id])));
    renderTourBar();
  }

  function renderSections() {
    const main = document.getElementById("sections");
    main.innerHTML = "";
    CATEGORIES.forEach((cat) => {
      const games = GAMES.filter((g) => g.category === cat.key && !isHidden(g.id));
      if (!games.length) return;

      const head = document.createElement("div");
      head.className = "section-head";
      const h2 = document.createElement("h2");
      h2.textContent = cat.title;
      const motto = document.createElement("p");
      motto.className = "section-motto";
      motto.textContent = cat.motto;
      head.appendChild(h2);
      head.appendChild(motto);
      main.appendChild(head);

      const grid = document.createElement("div");
      grid.className = "card-grid";
      games.forEach((g) => grid.appendChild(makeCard(g)));
      main.appendChild(grid);
    });
  }

  function renderDrawer() {
    const list = document.getElementById("hidden-list");
    const empty = document.getElementById("hidden-empty");
    list.innerHTML = "";
    empty.hidden = state.hidden.length !== 0;
    state.hidden.forEach((id) => {
      const g = byId[id];
      if (!g) return;
      const li = document.createElement("li");
      const span = document.createElement("span");
      span.textContent = g.name;
      const btn = document.createElement("button");
      btn.className = "plain-btn subtle";
      btn.textContent = "restore";
      btn.addEventListener("click", () => { toggle(state.hidden, id); renderAll(); });
      li.appendChild(span);
      li.appendChild(btn);
      list.appendChild(li);
    });
  }

  function renderAll() {
    renderRotation();
    renderSections();
    renderDrawer();
    renderDiscovery();
  }

  /* ---------------- drawer ---------------- */

  const drawerOverlay = document.getElementById("drawer-overlay");
  function openDrawer() { drawerOverlay.hidden = false; }
  function closeDrawer() { drawerOverlay.hidden = true; }

  document.getElementById("open-settings").addEventListener("click", openDrawer);
  document.getElementById("drawer-close").addEventListener("click", closeDrawer);
  drawerOverlay.addEventListener("click", (e) => { if (e.target === drawerOverlay) closeDrawer(); });

  document.getElementById("reset-played").addEventListener("click", () => {
    state.played = { date: todayISO(), ids: [] };
    touring = false; tourId = null;
    save();
    renderAll();
  });
  document.getElementById("reset-all").addEventListener("click", () => {
    if (!confirm("Reset all stars, hidden games, and played marks?")) return;
    localStorage.removeItem(STORE_KEY);
    location.reload();
  });

  /* ---------------- today's discovery ---------------- */
  /* Deterministic from the date so the whole family sees the same pick. */

  function renderDiscovery() {
    const section = document.getElementById("discovery");
    if (state.discoDismissed === todayISO()) { section.hidden = true; return; }
    const pool = GAMES.slice().sort((a, b) => a.id.localeCompare(b.id));
    const dayNum = Math.floor(Date.now() / 86400000);
    const game = pool[dayNum % pool.length];
    const cat = CATEGORIES.find((c) => c.key === game.category);

    document.getElementById("disc-name").textContent = game.name;
    document.getElementById("disc-tagline").textContent = game.tagline;
    document.getElementById("disc-desk").textContent = "From the " + cat.title + " desk";
    const starBtn = document.getElementById("disc-star");
    starBtn.textContent = isFav(game.id) ? "★ in your rotation" : "☆ add to rotation";
    section.hidden = false;

    document.getElementById("disc-play").onclick = () => openGame(game);
    starBtn.onclick = () => { if (!isFav(game.id)) toggle(state.favorites, game.id); renderAll(); };
    document.getElementById("disc-dismiss").onclick = () => {
      state.discoDismissed = todayISO();
      save();
      renderAll();
    };
  }

  /* ---------------- family sync codes ---------------- */
  /* A sync code is "DS1." + base64url JSON of {f: favorites, h: hidden}. */

  function exportCode() {
    const payload = JSON.stringify({ f: state.favorites, h: state.hidden });
    return "DS1." + btoa(payload).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function importCode(code) {
    code = (code || "").trim();
    if (!code.startsWith("DS1.")) throw new Error("That doesn't look like a sync code.");
    const b64 = code.slice(4).replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(b64));
    if (!Array.isArray(payload.f) || !Array.isArray(payload.h)) throw new Error("Malformed code.");
    // merge, so importing adds to (never wipes) this device's preferences
    let added = 0;
    for (const id of payload.f) if (byId[id] && !state.favorites.includes(id)) { state.favorites.push(id); added++; }
    for (const id of payload.h) if (byId[id] && !state.hidden.includes(id)) { state.hidden.push(id); added++; }
    save();
    return added;
  }

  const syncStatus = document.getElementById("sync-status");

  document.getElementById("sync-export").addEventListener("click", () => {
    const code = exportCode();
    document.getElementById("sync-code").value = code;
    const link = location.origin + location.pathname + "#sync=" + code;
    const copyText = navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject();
    copyText.then(
      () => { syncStatus.textContent = "Copied as a link — text it to the family. Pasting the code above also works."; },
      () => { syncStatus.textContent = "Couldn't reach the clipboard — copy the code above by hand."; }
    );
  });

  document.getElementById("sync-import").addEventListener("click", () => {
    try {
      const added = importCode(document.getElementById("sync-code").value);
      syncStatus.textContent = added
        ? "Imported — " + added + " preference" + (added === 1 ? "" : "s") + " added."
        : "Imported — nothing new to add.";
      renderAll();
    } catch (e) {
      syncStatus.textContent = e.message;
    }
  });

  function importFromURL() {
    const m = location.hash.match(/#sync=([A-Za-z0-9._-]+)/);
    if (!m) return;
    history.replaceState(null, "", location.pathname + location.search);
    if (!confirm("This link carries family game preferences (stars and hidden games). Add them to this device?")) return;
    try { importCode(m[1]); } catch (e) { /* bad code in URL — ignore */ }
  }

  /* ---------------- footer ---------------- */

  function renderMoreLinks() {
    const span = document.getElementById("more-links");
    MORE_GAMES_LINKS.forEach((l, i) => {
      const a = document.createElement("a");
      a.href = l.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = l.name;
      span.appendChild(a);
      if (i < MORE_GAMES_LINKS.length - 1) span.appendChild(document.createTextNode(", "));
    });
  }

  /* ---------------- go ---------------- */

  applyTheme();
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
  renderDateline();
  renderMoreLinks();
  importFromURL();
  renderAll();

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js");
  }
})();
