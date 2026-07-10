/* Link-health check for the catalog. Fetches every game URL, flags dead
   links and embed-flag drift, and writes a markdown report.

   Usage: node scripts/check-links.mjs [report.md]
   Prints the PROBLEM count to stdout (last line) and always exits 0;
   the workflow decides what to do with the count. */

import { readFile, writeFile } from "node:fs/promises";

const src = await readFile(new URL("../games.js", import.meta.url), "utf8");
const { GAMES } = new Function(src + "; return { GAMES };")();

const UA = "Mozilla/5.0 (compatible; DailySparksLinkCheck/1.0; +https://dsparks.github.io/daily-games/)";

async function check(game) {
  let res;
  try {
    res = await fetch(game.url, {
      redirect: "follow",
      headers: { "user-agent": UA, accept: "text/html,*/*" },
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    return { game, level: "PROBLEM", note: "fetch failed: " + (e.cause?.code || e.name || e.message) };
  }

  const finalHost = new URL(res.url).host.replace(/^www\./, "");
  const origHost = new URL(game.url).host.replace(/^www\./, "");
  const hostMoved = finalHost !== origHost;

  if (res.status === 404 || res.status === 410 || res.status >= 500)
    return { game, level: "PROBLEM", note: `HTTP ${res.status}` };
  if (res.status === 403 || res.status === 429)
    return { game, level: "WARN", note: `HTTP ${res.status} — likely bot-blocking, verify in a browser` };
  if (!res.ok)
    return { game, level: "WARN", note: `HTTP ${res.status}` };

  // embed drift: a game we frame may have started refusing frames
  if (game.embed) {
    const xfo = res.headers.get("x-frame-options");
    const csp = res.headers.get("content-security-policy") || "";
    if (xfo || /frame-ancestors/i.test(csp))
      return { game, level: "PROBLEM", note: `embed:true but now sends ${xfo ? "X-Frame-Options: " + xfo : "CSP frame-ancestors"} — set embed:false` };
  }

  if (hostMoved)
    return { game, level: "WARN", note: `redirects to ${res.url} — update the catalog URL` };
  return { game, level: "OK", note: "" };
}

// modest concurrency, politely
const results = [];
const queue = [...GAMES];
await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length) results.push(await check(queue.shift()));
}));

const problems = results.filter((r) => r.level === "PROBLEM");
const warns = results.filter((r) => r.level === "WARN");

let md = `## Link health — ${problems.length} problem(s), ${warns.length} warning(s) of ${GAMES.length} games\n\n`;
if (problems.length) {
  md += "### Problems (action needed)\n\n";
  for (const r of problems) md += `- **${r.game.name}** (\`${r.game.id}\`) — ${r.note} — ${r.game.url}\n`;
  md += "\n";
}
if (warns.length) {
  md += "### Warnings (worth a look)\n\n";
  for (const r of warns) md += `- **${r.game.name}** (\`${r.game.id}\`) — ${r.note}\n`;
  md += "\n";
}
if (!problems.length && !warns.length) md += "All clear. 📰\n";

await writeFile(process.argv[2] || "report.md", md);
console.log(problems.length);
