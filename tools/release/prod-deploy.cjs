#!/usr/bin/env node
// prod-deploy.cjs — the ONLY thing that ships popty.app production (cs #537).
//
// WHY. 259 production deployments in the 7 days to 26 Nov (Tom: "259????!!!!! that's too many - it's screwing us").
// 250 were ignore-step skips Vercel still bills; the rest were Vercel builds. Tom, 26 Nov: "popty will have to build
// locally too - perhaps on a schedule, to not choke the machines". So:
//   • git pushes create NO Vercel deployment (vercel.json git.deploymentEnabled.main = false);
//   • this script builds origin/main HERE, on watson-1 (`vercel build --prod`), and uploads the output prebuilt
//     (`vercel deploy --prebuilt --prod`) — Vercel runs no build and bills no build minutes;
//   • it ships only when a file popty.app actually SHIPS changed since the live commit (tools/release/deployed-changed.cjs),
//   • at most once an hour on the timer (TICK), unless the newest unshipped commits include a [hotfix]/[release]
//     subject — that is a worker's "ship now", honoured on the next 10-minute tick;
//   • `--now` (popty-prod-ship-now.service) is Tom's / a worker's manual ship-now: no hour floor.
// The unit runs at Nice 19, idle IO, CPUWeight 10, MemoryMax 7G (ops/systemd/popty-prod-deploy.service), so a build
// never chokes the box; both units share one flock, so two builds never run at once.
//
// Usage: node tools/release/prod-deploy.cjs [--now] [--force] [--dry-run] [--build-only]
//   --now         ignore the one-an-hour floor          --force   build even if nothing deployable changed
//   --dry-run     decide and say, build nothing         --build-only  build, upload nothing
// Exit 0 shipped or nothing to do · 1 failed (a failed build is not retried until main moves)
"use strict";
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const TEAM = "team_XcEJhX2yjHfaRczroR0QOOdf";
const PROJECT = "prj_FUHJ5A3KZjnJqIBIpk1syH6ttHPY"; // ssi-dashboard-v7 → popty.app
const DOMAIN = "popty.app";
const REMOTE = "https://github.com/thomascassidyzm/ssi-dashboard-v7.git";
const HOME = os.homedir();
const CLONE = process.env.POPTY_DEPLOY_CLONE || path.join(HOME, ".cs-builds", "popty-prod-prebuilt");
// The build's node and vercel CLI. A cache: any clean-up may delete it, and ensureTools() puts it back (cs #468: the
// 20 Dec clean-out of watson-1 removed it and nothing shipped until 30 Dec). Vercel CLI = the SSi staging route's version.
const CACHE = path.join(HOME, ".cache", "cs-prebuilt");
const NODE = "v22.23.3", NODE_SHA256 = "df450af89261115ef9f9e3830c3eeb2cc9213b63c720b1af623cb5dcbe2e02de"; // linux-x64 .tar.xz
const VERCEL_CLI = "65.15.0", CLI_BEFORE = "2026-12-30"; // its hundreds of dependencies are open ranges: nothing published later is taken
const STATE = path.join(HOME, ".local", "state", "watson-builds");
const FAILED = path.join(STATE, "popty-prod-failed.sha");
const HOUR_FLOOR_MS = 55 * 60e3; // "hourly": a 10-min tick, and at most one ship per ~hour
const MARKER = /^\[(release|hotfix)\]/;

const flags = new Set(process.argv.slice(2));
const NOW = flags.has("--now"), FORCE = flags.has("--force"), DRY = flags.has("--dry-run"), BUILD_ONLY = flags.has("--build-only");
const log = (m) => console.log(`popty-prod-deploy: ${m}`);
const TOKEN = () => fs.readFileSync(path.join(HOME, ".secrets", "vercel.env"), "utf8").match(/^(?:export\s+)?VERCEL_TOKEN=["']?([^"'\s]+)/m)[1];
const api = async (p) => (await fetch(`https://api.vercel.com${p}${p.includes("?") ? "&" : "?"}teamId=${TEAM}`, { headers: { Authorization: `Bearer ${TOKEN()}` } })).json();
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], ...opts }).trim();
const git = (args) => sh("git", args, { cwd: CLONE });

// The decision, kept pure so it can be read in one place.
//   live: { sha, createdMs } of what popty.app serves; head: origin/main sha; changed: 0 deployable files changed,
//   1 none changed, 2 could not tell (treated as changed); marked: a [hotfix]/[release] subject in live..head.
function decide({ live, head, changed, marked, failedSha, nowMs, now, force }) {
  if (head === failedSha && !force) return { ship: false, why: `${head.slice(0, 9)} failed to build last time; waiting for main to move` };
  if (live && live.sha === head && !force) return { ship: false, why: `${DOMAIN} already serves ${head.slice(0, 9)}` };
  if (changed === 1 && !force) return { ship: false, why: `main moved to ${head.slice(0, 9)} but nothing ${DOMAIN} ships changed since ${live.sha.slice(0, 9)}` };
  const age = live ? nowMs - live.createdMs : Infinity;
  if (!now && !marked && !force && age < HOUR_FLOOR_MS)
    return { ship: false, why: `deployable change waiting; last ship ${Math.round(age / 60e3)} min ago, next within the hour (ship now: systemctl --user start popty-prod-ship-now)` };
  return { ship: true, why: `${changed === 0 ? "deployable files changed" : changed === 2 ? "could not tell what changed" : "forced"} ${live ? live.sha.slice(0, 9) : "?"}..${head.slice(0, 9)}${marked ? " (hotfix marker)" : now ? " (ship now)" : ""}` };
}

async function liveDeployment() {
  const alias = await api(`/v4/aliases/${DOMAIN}`);
  if (!alias.deploymentId) return null;
  const d = await api(`/v13/deployments/${alias.deploymentId}`);
  return { id: d.id, sha: d.meta && d.meta.githubCommitSha, createdMs: d.createdAt || d.created, state: d.readyState };
}

// Each tool is built in a side folder and renamed into place, so a half-finished fetch is never used.
function ensureTools() {
  const nodeDir = path.join(CACHE, "node22"), cliDir = path.join(CACHE, "vercel-cli");
  const findNode = () => fs.existsSync(nodeDir) && fs.readdirSync(nodeDir).find((d) => d.startsWith("node-v22") && fs.existsSync(path.join(nodeDir, d, "bin", "node")));
  const vercel = path.join(cliDir, "node_modules", ".bin", "vercel");
  const { VERCEL_TOKEN: _never, ...bare } = process.env; // downloaded code never sees the token
  const fetchInto = (dest, what, fill) => {
    log(`${what} missing; fetching it`);
    fs.mkdirSync(CACHE, { recursive: true });
    const tmp = fs.mkdtempSync(path.join(CACHE, ".fetch-"));
    try {
      const made = fill(tmp);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      if (fs.existsSync(dest)) fs.renameSync(dest, `${dest}.broken-${Date.now()}`);
      fs.renameSync(made, dest);
    } catch (e) {
      throw new Error(`BUILD TOOLS MISSING, nothing ships until fixed: could not fetch ${what}: ${String(e.message || e).split("\n")[0]}`);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  };
  if (!findNode()) {
    const name = `node-${NODE}-linux-x64`;
    fetchInto(path.join(nodeDir, name), `node ${NODE}`, (tmp) => {
      const tar = path.join(tmp, "node.tar.xz");
      sh("curl", ["-fsSL", "--retry", "3", "--max-time", "300", "-o", tar, `https://nodejs.org/dist/${NODE}/${name}.tar.xz`], { env: bare });
      const got = crypto.createHash("sha256").update(fs.readFileSync(tar)).digest("hex");
      if (got !== NODE_SHA256) throw new Error(`checksum ${got} is not the published one`);
      sh("tar", ["-xJf", tar, "-C", tmp], { env: bare });
      return path.join(tmp, name);
    });
  }
  const PATH = `${path.join(nodeDir, findNode(), "bin")}:${process.env.PATH}`;
  if (!fs.existsSync(vercel)) {
    fetchInto(cliDir, `vercel CLI ${VERCEL_CLI}`, (tmp) => {
      const dir = path.join(tmp, "cli");
      fs.mkdirSync(dir);
      sh("npm", ["install", "--prefix", dir, "--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error", `--before=${CLI_BEFORE}`, `vercel@${VERCEL_CLI}`], { env: { ...bare, PATH }, timeout: 600000 });
      sh(path.join(dir, "node_modules", ".bin", "vercel"), ["--version"], { env: { ...bare, PATH } });
      return dir;
    });
  }
  return { PATH, vercel };
}

// Three failed ticks in a row are told once, with the last error, and once more on recovery (cs #468: 10 days of failures
// told nobody). Told by PERSON through the surface's notice door, as tools/qa/daily-course-check.cjs does; command-surface's
// room-notice.cjs looks rooms up in the box's own database, which on watson-1 is the idle fallback's. An undelivered line is
// tried again next tick. What was told is saved BEFORE it is sent, so a state file that cannot be written means silence and
// a log line, never the same message every tick. error: this tick's failure, or null when popty.app is up to date.
const NOTICE_STATE = path.join(STATE, "popty-prod-notice.json"), TELL_AFTER = 3;
const saveNotice = (st) => {
  if (!st) return fs.rmSync(NOTICE_STATE, { force: true });
  fs.writeFileSync(`${NOTICE_STATE}.new`, JSON.stringify(st)); // renamed into place: a full disk cannot leave half a file
  fs.renameSync(`${NOTICE_STATE}.new`, NOTICE_STATE);
};
async function sendNotice(text) {
  try {
    const surface = process.env.CS_SURFACE || "http://localhost:4317";
    const cookie = fs.readFileSync(path.join(HOME, ".cs-cron-session"), "utf8").trim(); // the timers' own identity
    const r = await fetch(`${surface}/api/surface-notice`, { method: "POST", signal: AbortSignal.timeout(20000),
      headers: { "Content-Type": "application/json", Cookie: `cs_user=${cookie}`, Origin: surface },
      body: JSON.stringify({ toPerson: process.env.POPTY_DEPLOY_NOTICE_PERSON || "tom", relay: "popty-prod-deploy", text }) });
    const j = await r.json();
    const sent = r.ok && !!(j.delivered || j.queued || j.duplicate);
    log(sent ? "notice sent" : `notice NOT delivered: HTTP ${r.status}`);
    return sent;
  } catch (e) { log(`notice NOT delivered: ${e.name}`); return false; } // the name only: the message can quote the login
}
// Never throws: what happens to the notice never changes how the deploy itself ended.
async function notice(error) {
  try {
    let st = { fails: 0 };
    try { st = JSON.parse(fs.readFileSync(NOTICE_STATE, "utf8")); } catch {}
    if (!error) {
      saveNotice(null);
      if (st.told && !await sendNotice(`Popty website deploy on watson-1 works again; it had been failing since ${st.since}.`)) saveNotice(st);
      return;
    }
    st = { ...st, fails: st.fails + 1, since: st.fails ? st.since : new Date().toISOString().slice(0, 16) + "Z", error };
    const tell = st.fails >= TELL_AFTER && !st.told;
    saveNotice(tell ? { ...st, told: true } : st);
    if (tell && !await sendNotice(`Popty website deploy on watson-1 has failed ${TELL_AFTER} ticks in a row, since ${st.since}; popty.app keeps its last version. Last error: ${error.slice(0, 500)}. Said once; once more when it works again.`)) saveNotice(st);
  } catch (e) { log(`notice state not saved (${e.code || e.name}): ${NOTICE_STATE}`); }
}
const lastError = () => { try { return JSON.parse(fs.readFileSync(NOTICE_STATE, "utf8")).error; } catch { return ""; } };

// Returns the failure still standing, null when popty.app is up to date, undefined when this run proves neither.
async function main() {
  fs.mkdirSync(STATE, { recursive: true });
  if (!fs.existsSync(path.join(CLONE, ".git"))) sh("git", ["clone", "-q", "--branch", "main", REMOTE, CLONE]);
  git(["fetch", "-q", "origin", "main"]);
  git(["reset", "-q", "--hard", "origin/main"]);
  git(["clean", "-qfdx", "-e", "node_modules", "-e", ".vercel/project.json"]);
  const head = git(["rev-parse", "HEAD"]);
  const live = await liveDeployment();
  let changed = 2, marked = false;
  if (live && live.sha) {
    try { execFileSync("git", ["cat-file", "-e", `${live.sha}^{commit}`], { cwd: CLONE }); } catch { git(["fetch", "-q", "origin", live.sha]); }
    try { execFileSync("node", ["tools/release/deployed-changed.cjs", live.sha, head], { cwd: CLONE, stdio: "ignore" }); changed = 0; }
    catch (e) { changed = e.status === 1 ? 1 : 2; }
    marked = git(["log", "--format=%s", `${live.sha}..${head}`]).split("\n").some((s) => MARKER.test(s));
  }
  const failedSha = fs.existsSync(FAILED) ? fs.readFileSync(FAILED, "utf8").trim() : "";
  const v = decide({ live, head, changed, marked, failedSha, nowMs: Date.now(), now: NOW, force: FORCE });
  log(v.why + (v.ship ? "" : " — no build"));
  if (DRY) return;
  // a failed build is not retried until main moves, so these quiet ticks are the same failure, still standing
  if (!v.ship) return live && live.sha === head ? null : head === failedSha ? lastError() || v.why : changed === 1 ? null : undefined;

  const { PATH, vercel } = ensureTools();
  fs.mkdirSync(path.join(CLONE, ".vercel"), { recursive: true });
  fs.writeFileSync(path.join(CLONE, ".vercel", "project.json"), JSON.stringify({ orgId: TEAM, projectId: PROJECT }));
  const env = { ...process.env, PATH, VERCEL_TOKEN: TOKEN(), NODE_OPTIONS: "--max-old-space-size=6144" };
  const run = (args, stdio) => execFileSync(vercel, args, { cwd: CLONE, env, encoding: "utf8", stdio: stdio || ["ignore", "inherit", "inherit"] });
  const t0 = Date.now();
  try {
    run(["pull", "--yes", "--environment=production"]);
    run(["build", "--yes", "--prod"]);
  } catch (e) {
    fs.writeFileSync(FAILED, head + "\n");
    log(`BUILD FAILED at ${head.slice(0, 9)} — not retried until main moves (${FAILED})`);
    throw e;
  } finally {
    for (const f of fs.readdirSync(path.join(CLONE, ".vercel"))) if (f.startsWith(".env")) fs.rmSync(path.join(CLONE, ".vercel", f));
  }
  const built = Math.round((Date.now() - t0) / 1000);
  if (BUILD_ONLY) { log(`built ${head.slice(0, 9)} in ${built} s into ${CLONE}/.vercel/output; nothing uploaded`); return; }
  // Over the CLI's 15,000-file limit the output goes up as one archive.
  const files = Number(sh("bash", ["-c", "find .vercel/output -type f | wc -l"], { cwd: CLONE }));
  const subject = git(["log", "-1", "--format=%s", head]);
  const t1 = Date.now();
  run(["deploy", "--prebuilt", "--prod", "--yes", ...(files > 12000 ? ["--archive=tgz"] : []),
    "--meta", "githubCommitRef=main", "--meta", `githubCommitSha=${head}`, "--meta", `githubCommitMessage=${subject.slice(0, 200)}`, "--meta", "cs=popty-prod-deploy"],
  ["ignore", "pipe", "inherit"]);
  const now = await liveDeployment();
  const ok = now && now.state === "READY" && now.sha === head;
  log(`${head.slice(0, 9)} built in ${built} s (${files} files), uploaded in ${Math.round((Date.now() - t1) / 1000)} s; ${DOMAIN} → ${now && now.id} ${now && now.state} ${String(now && now.sha || "").slice(0, 9)}${ok ? "" : " — NOT this build"}`);
  if (!ok) throw new Error(`uploaded ${head.slice(0, 9)}, but ${DOMAIN} does not serve it`);
  return null;
}
module.exports = { decide, ensureTools, notice, MARKER, HOUR_FLOOR_MS };
if (require.main === module) main().then((standing) => standing === undefined ? null : notice(standing), async (e) => {
  const why = String(e && e.message || e).split("\n")[0];
  console.error(`popty-prod-deploy: FAILED ${why}`);
  if (!DRY && !BUILD_ONLY) await notice(why);
  process.exitCode = 1;
});
