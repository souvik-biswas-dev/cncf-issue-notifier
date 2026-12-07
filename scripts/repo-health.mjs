// Which repos actually respond to outside contributors?  Run before changing repoModes:
//   GITHUB_TOKEN=$(gh auth token) npm run health
// For each repo: external-author PRs merged in the last 90 days, median time-to-merge,
// and how long currently-open external PRs have been waiting.
import fs from "node:fs";
const cfg = JSON.parse(fs.readFileSync(new URL("../config.json", import.meta.url), "utf8"));
const repos = process.argv.slice(2).length ? process.argv.slice(2) : cfg.repos;
const headers = { Accept: "application/vnd.github+json", "User-Agent": "cncf-issue-notifier",
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
const EXTERNAL = new Set(["CONTRIBUTOR", "FIRST_TIME_CONTRIBUTOR", "FIRST_TIMER", "NONE"]);
const DAY = 86_400_000, since = Date.now() - 90 * DAY;
const med = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
const fmt = (d) => (d == null ? "  -  " : d < 1 ? "<1d" : `${d.toFixed(0)}d`);

async function pulls(repo, state) {
  const out = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(`https://api.github.com/repos/${repo}/pulls?state=${state}&sort=created&direction=desc&per_page=100&page=${page}`, { headers });
    if (!res.ok) throw new Error(`${repo}: HTTP ${res.status}`);
    const items = await res.json();
    out.push(...items);
    if (items.length < 100 || Date.parse(items.at(-1).created_at) < since) break;
  }
  return out.filter((p) => EXTERNAL.has(p.author_association) && p.user?.type !== "Bot");
}

console.log("repo".padEnd(42), "ext.merged/90d  median-merge  open-ext  median-open-age  stale>30d");
for (const repo of repos) {
  try {
    const closed = (await pulls(repo, "closed")).filter((p) => Date.parse(p.created_at) >= since);
    const merged = closed.filter((p) => p.merged_at);
    const open = await pulls(repo, "open");
    const ages = open.map((p) => (Date.now() - Date.parse(p.created_at)) / DAY);
    const ttm = merged.map((p) => (Date.parse(p.merged_at) - Date.parse(p.created_at)) / DAY);
    console.log(repo.padEnd(42), String(merged.length).padStart(5), "/", String(closed.length).padEnd(8),
      fmt(med(ttm)).padStart(8), String(open.length).padStart(10), fmt(med(ages)).padStart(14), String(ages.filter((a) => a > 30).length).padStart(11));
  } catch (e) { console.log(repo.padEnd(42), e.message); }
}
console.log("\nRead it as: high ext.merged + short median-merge = maintainers merge outsiders. Many stale open PRs = PRs rot there.");
