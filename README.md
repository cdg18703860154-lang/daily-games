# The Daily Sparks

A single-page, zero-dependency hub for the web's best **daily games** — words, maps, movies, and logic — styled like the puzzle page of a good newspaper.

**Live:** https://dsparks.github.io/daily-games/

## How it works

- **Star** (☆) the games your family plays every day; they gather in *My Daily Rotation* at the top.
- **Play today's paper** walks you through your rotation one game at a time — each opens in a new tab, you stamp it ✓ done, and the next one tees up.
- **Played marks** reset automatically at local midnight.
- **Hide** (✕ on hover) games you'll never play; restore them from the *Back Office* drawer in the footer.
- Games verified iframe-friendly get a **⊞ "play right here"** button that opens them in an in-page player. Everything else opens in a new tab (most big publishers — NYT, LinkedIn, Merriam-Webster — block framing).
- **Today's Discovery** spotlights one game a day (same pick for everyone) so you keep finding games you didn't know about.
- **Family sync**: preferences are per-browser, so the *Back Office* drawer can copy a sync link/code to text to another device, where it merges in.
- **Installable**: on a phone, "Add to Home Screen" gives you an app icon and offline-capable shell (PWA).
- All preferences live in this browser's `localStorage`. Nothing is sent anywhere; there are no accounts, no analytics, no cookies.

## Catalog maintenance

A GitHub Action ([link-health.yml](.github/workflows/link-health.yml)) checks every catalog URL each Monday: dead links, domain moves, and embed-flag drift (a framed game that starts sending `X-Frame-Options`). Problems open/update an issue labeled `link-health`. Run it on demand from the Actions tab, or locally:

```sh
node scripts/check-links.mjs report.md
```

## Adding or editing games

Everything is data — edit [`games.js`](games.js):

```js
{ id: "my-game",          // stable slug; never change once shipped (it keys saved prefs)
  name: "My Game",
  url: "https://example.com/",
  tagline: "One line, classified-ad voice.",
  category: "words",      // words | geo | screen | logic
  embed: false,           // true only if the site allows framing (no X-Frame-Options / CSP frame-ancestors)
  badge: "NYT" }          // optional family stamp
```

To check whether a site allows embedding:

```sh
curl -sI -L https://example.com/ | grep -iE 'x-frame-options|content-security-policy'
```

No headers → probably embeddable; `DENY`, `SAMEORIGIN`, or `frame-ancestors` → keep `embed: false`.

## Local development

No build step. Serve the folder any way you like:

```sh
python -m http.server 8000
```

then open http://localhost:8000.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure: masthead, rotation, sections, player, settings drawer |
| `styles.css` | Newspaper design system (light "Morning Edition" + dark "Evening Edition") |
| `app.js` | State, rendering, rotation walkthrough, iframe player |
| `games.js` | The catalog (~65 games, July 2026) |
