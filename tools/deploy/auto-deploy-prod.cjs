#!/usr/bin/env node
/*
 * auto-deploy-prod.cjs — makes "main = served checkout" true by construction.
 * (Proof commit, job #396: a trivial line for the timer alone to deploy.)
 *
 * Tom, 2026-09-20, after the Voice Lab fix sat merged on origin/main for hours
 * while the served checkout (ssi-dashboard-v7-clean-prod) stayed behind it:
 * "main = served checkout isn't it?" It wasn't, until this. Polled every 2
 * minutes by a systemd --user timer (ops/systemd/ssi-auto-deploy.timer) rather
 * than a webhook, because a poll needs nothing listening on a port and nothing
 * to secure — Tom's call, simpler than a webhook on this box.
 *
 * Each tick: fetch origin/main, and if the served checkout is clean and behind
 * and a true fast-forward (never diverged), fast-forward it and restart the
 * three units that run out of it. A dirty tree is never touched — it is
 * somebody's in-progress work — and posts one line to the Popty project
 * channel so it doesn't sit silently stale. QUIET IS SILENT, A CHANGE IS LOUD
 * (the same doctrine as tools/round-index/nightly.cjs): an up-to-date tick
 * writes one log line and says nothing, and so does a deploy that restarted
 * no service (static-only); a deploy that restarted a unit, a dirty-skip, or
 * a diverged/failed unit posts to the channel.
 *
 * The frontend (Vue/Vite) is NOT served from this checkout — it is a Vercel
 * SPA that deploys itself on push to main (see src/views/admin/voicelab/
 * labApi.js's header comment and vercel.json's rewrites). Nothing here builds
 * dist/; if that ever changes and a local process starts serving it, add the
 * rebuild step where REBUILD_FRONTEND is marked below rather than running an
 * unused `vite build` on every tick for no server that reads it.
 *
 *   node tools/deploy/auto-deploy-prod.cjs [--once] [--no-notice]
 *   node tools/deploy/auto-deploy-prod.cjs --check     read only: the commit each service runs, and any build running
 *
 * Exit codes: 0 ran (whether or not it deployed), 2 could not run at all, or a
 * unit is down, not answering, or running code older than the deployed commit.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PROD_DIR = process.env.AUTO_DEPLOY_PROD_DIR || '/home/tomcassidy/SSi/ssi-dashboard-v7-clean-prod';
const { UNITS, BUILDER, HEALTH_PORT, unitFor, isBridge, builderBusy } = require('./popty-units.cjs');
// Each unit's ExecStart entry point, as in ops/systemd/popty-user/*.service;
// every unit also runs SYNTAX_GATE in ExecStartPre, so it is in every graph.
const UNIT_ENTRY = {
  'popty-production-api': 'services/production-api.cjs',
  [BUILDER]: 'services/course-builder-api.cjs',
  'popty-phase8-audio': 'services/phases/phase8-audio-v13.cjs',
};
const SYNTAX_GATE = 'tools/check-service-syntax.cjs';
// THE DRAIN GATE (cs #285, 2026-12-01: three restarts in 33 min cut Kai's cs #198
// Sinhala render). Before this tick fast-forwards or restarts a RUNNING unit it
// asks work-stamp.drainState(): any render/apply call in flight or within the
// last 5 min, or a hold from tools/deploy/restart-hold.cjs, and it HOLDS —
// no fast-forward, no restart, marker untouched — and tries again next tick.
// When Popty is quiet, every commit merged meanwhile and every queued restart
// request (restart-hold.cjs request) go out as ONE restart. A request with
// --now skips the wait. Down units are always retried: restarting a dead unit
// cuts nothing.
const workStamp = require('../../services/shared/work-stamp.cjs');
const STAMP_DIR = process.env.POPTY_WORK_STAMP_DIR || workStamp.STAMP_DIR;
const REQ_DIR = path.join(STAMP_DIR, 'requests');
// {sha, since, longNoticed} of the current hold, for one notice per hold, not one per tick.
const HELD_MARK = process.env.AUTO_DEPLOY_HELD_MARK || '/home/tomcassidy/.local/log/ssi-auto-deploy.held.json';
const LONG_HOLD_MS = 3 * 3600e3;
const { graphOf, unitsFor } = require('./unit-restart-set.cjs');
const SURFACE = process.env.CS_SURFACE || 'http://localhost:4317';
const CHANNEL_CWD = '/home/tomcassidy/SSi/ssi-dashboard-v7-clean';
const LOG = process.env.AUTO_DEPLOY_LOG || '/home/tomcassidy/.local/log/ssi-auto-deploy.log';
const DIRTY_MARK = process.env.AUTO_DEPLOY_DIRTY_MARK || '/home/tomcassidy/.local/log/ssi-auto-deploy.dirty-notice';
// Written ONLY after every unit in UNITS comes back active. Read on the next
// tick as "what HEAD is actually live", never inferred from git alone — see
// the pure functions below for why comparing HEAD to origin/main was the bug.
const DEPLOYED_MARK = process.env.AUTO_DEPLOY_DEPLOYED_MARK || '/home/tomcassidy/.local/log/ssi-auto-deploy.deployed-sha';
// Dedup for the "still down" notice: only speak when the failing SET changes.
const FAILED_MARK = process.env.AUTO_DEPLOY_FAILED_MARK || '/home/tomcassidy/.local/log/ssi-auto-deploy.failed-units';
// {unit: sha}: restarted for that sha and still not running it. Not restarted again until main moves,
// or a restart that cannot help would cut the service every tick.
const STALE_MARK = process.env.AUTO_DEPLOY_STALE_MARK || '/home/tomcassidy/.local/log/ssi-auto-deploy.stale.json';

/*
 * ── Pure decision logic (the part a test can hold still) ───────────────────
 *
 * The bug this replaces: the old tick compared HEAD to origin/main and did
 * nothing at all once they matched — including on every tick after a restart
 * had silently failed. A failed unit stayed down forever because nothing
 * downstream of "up to date" ever looked at systemctl again. These three
 * functions are the fix, kept pure so the logic is provable without a git
 * checkout, a systemd user session, or a network call.
 */

/*
 * Restart only when the deploy can change what the running servers do (Tom,
 * job #255, after #244: 19 restarts in a day, 5 with no server code changed,
 * each one breaking live proofreader sessions). The rule is an ALLOWLIST OF
 * PATHS THAT CANNOT AFFECT A SERVER — everything else restarts, so an unknown
 * path errs toward restarting. Deliberately NOT static, because services read
 * them at or after boot: services/, tools/ (except one-off tools/course-optimization sweeps; units run tools/check-service-
 * syntax.cjs; services require tools/lib), package.json + lockfile,
 * automation.config.json, apml/, vfs/, labs/, schemas/, prompts/, public/vfs,
 * public/prompts, docs/pair-contracts, docs/pods, docs/sector-pods,
 * docs/explainer-*, docs/audio-repair-*, src/explainer/pack.json, root
 * SYSTEM.md / ralph-methodology.md / synonym-choice-architecture.md /
 * course-methodology-canon.md (live readFileSync), env files, ops/systemd.
 */
const STATIC_ONLY = [
  /^src\/(?!explainer\/pack\.json$)/,     // Vue SPA: Vercel serves it, not these units
  /^public\/evidence\//,                   // published evidence, served as files
  /^e2e\//,
  /^archive\//,
  /^WORKLIST\.md$/,
  /^course-methodology-canon\.md$/,         // judged by agents; no unit reads it (grep services/)
  // One-off dated course-optimization sweeps run by hand; the one a service
  // require.resolve()s stays a restart trigger.
  /^tools\/course-optimization\/(?!ara-lb-progressive-label-2026-10-11\.cjs$)/,
  // Batch evidence/briefs; only systemd units, the TTS budgets file and the watchdog are live.
  /^ops\/(?!systemd\/|launchd\/|watchdog\/|tts-spend-budgets\.json$)/,
  /^CLAUDE\.md$/,
  /^README\.md$/,
  /^index\.html$/,
  /^vercel\.json$/,
  /^(vite|tailwind|postcss)\.config\.js$/,
  /^docs\/(?!pair-contracts\/|pods\/|sector-pods\/|explainer-|audio-repair-)/,
  /\.test\.(c|m)?js$/,                     // tests are never loaded by a unit
];

/**
 * {restart, units, reason} for a list of changed paths. Empty list = nothing
 * moved. `units` is WHICH units the change touches (job #96): with `graphs`
 * (from unitGraphs() — one derived require graph per unit) a live path
 * restarts only the units whose graph holds or names it; with no graphs, or
 * on any doubt inside unitsFor(), every unit restarts, exactly as before #96.
 */
function restartDecision (changedFiles, graphs = null) {
  const all = graphs ? Object.keys(graphs) : UNITS.slice();
  if (!changedFiles || changedFiles.length === 0) return { restart: false, units: [], reason: 'no files changed' };
  const live = changedFiles.filter((f) => !STATIC_ONLY.some((re) => re.test(f)));
  if (!live.length) return { restart: false, units: [], reason: `only static paths changed (${changedFiles.length} file(s), e.g. ${changedFiles[0]})` };
  if (!graphs) {
    return { restart: true, units: all, reason: `server-side path changed: ${live.slice(0, 3).join(', ')}${live.length > 3 ? ` (+${live.length - 3} more)` : ''}` };
  }
  const { units, reasons } = unitsFor(live, graphs);
  const spared = all.filter((u) => !units.includes(u));
  return {
    restart: units.length > 0,
    units,
    reason: `${reasons.slice(0, 3).join('; ')}${reasons.length > 3 ? ` (+${reasons.length - 3} more)` : ''}` +
      (spared.length ? ` — spared ${spared.join(', ')}: no changed file in their require graph or named by their code` : ''),
  };
}

/** The derived require graph of each unit, read from `root` (the NEW tree). */
function unitGraphs (root) {
  const readFile = (rel) => { try { const p = path.join(root, rel); if (fs.statSync(p).isDirectory()) return null; return fs.readFileSync(p, 'utf8'); } catch { return null; } };
  const listDir = (rel) => { try { return fs.readdirSync(path.join(root, rel)).map((x) => path.posix.join(rel, x)); } catch { return null; } };
  return Object.fromEntries(Object.entries(UNIT_ENTRY).map(([u, entry]) => [u, graphOf({ readFile, listDir, entries: [entry, SYNTAX_GATE] })]));
}

/**
 * The gate, pure. `wouldRestart` is the units this tick would restart (a cheap
 * over-estimate is fine: holding a deploy that might have spared a unit only
 * delays it; cutting a render loses work). Hold when one of them is RUNNING
 * and Popty is busy, unless a request said --now.
 */
function gateDecision (wouldRestart, activeBefore, drain, requests = []) {
  const cutting = wouldRestart.filter((u) => activeBefore[u]);
  if (!cutting.length) return { hold: false, cutting };
  if (requests.some((r) => r.now)) return { hold: false, cutting, forced: true };
  return { hold: !!(drain && drain.busy), cutting };
}

function readRequests () {
  try {
    return fs.readdirSync(REQ_DIR).filter((n) => n.endsWith('.json')).map((n) => {
      try { const r = { file: path.join(REQ_DIR, n), ...JSON.parse(fs.readFileSync(path.join(REQ_DIR, n), 'utf8')) }; if (Array.isArray(r.units)) r.units = r.units.map(unitFor); return r; } catch { return null; }
    }).filter(Boolean);
  } catch { return []; }
}

/** True once every named unit answered `systemctl is-active` truthy. */
function allActive (activeByUnit) {
  return Object.values(activeByUnit).every(Boolean);
}

/**
 * Which units to (re)start this tick, given what's active RIGHT NOW.
 *
 * - HEAD has moved past what we last recorded as fully deployed → this is a
 *   fresh deploy; restart every unit the change touches (job #96: the units
 *   whose derived require graph holds a changed file — all of them when in
 *   doubt), regardless of current health, because a unit that happens to be
 *   "active" is still running the OLD code. Units the change provably does
 *   not touch are spared, but a spared unit that is DOWN is still retried.
 * - HEAD matches the last fully-deployed marker → nothing moved, so only
 *   retry whichever units are not currently active.
 */
function unitsToRestart (headSha, deployedSha, activeByUnit, needsRestart = true) {
  const units = Object.keys(activeByUnit);
  const down = units.filter((u) => !activeByUnit[u]);
  if (deployedSha === headSha || !needsRestart) return down;
  // needsRestart is either `true` (every unit — the pre-#96 answer) or the
  // list of units the change touches; a down unit is retried either way.
  const touched = needsRestart === true ? units : needsRestart;
  return units.filter((u) => touched.includes(u) || down.includes(u));
}

/**
 * The marker value to write for this tick. Advances to HEAD only when every
 * unit is active afterwards; otherwise stays at whatever it was, so a still-
 * failing unit is retried again next tick instead of being marked done.
 */
function nextDeployedSha (headSha, deployedSha, activeByUnitAfter) {
  return allActive(activeByUnitAfter) ? headSha : deployedSha;
}

/**
 * What is wrong with the commit a unit reports, or null. `active` alone is not proof: the builder was active on
 * 25 Dec code for four days. A unit just restarted must report `head`; a spared one may be behind, as long as
 * nothing changed since touches it. `changed` is the diff from its commit to `head`, null if git cannot say.
 */
function commitProblem (unit, { commit, head, changed, graphs, restarted = false }) {
  if (!commit) return { stale: false, text: `${unit} is not reporting which commit it runs` };
  if (commit === head) return null;
  const text = `${unit} is running ${commit.slice(0, 7)}, not the deployed ${head.slice(0, 7)}`;
  if (restarted || !changed) return { stale: true, text };
  return restartDecision(changed, graphs).units.includes(unit) ? { stale: true, text } : null;
}

const noNotice = process.argv.includes('--no-notice');

function log(s) {
  const line = `${new Date().toISOString()} ${s}\n`;
  try { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.appendFileSync(LOG, line); } catch { /* the console line below is the floor */ }
  process.stdout.write(line);
}

function git(args) {
  return execFileSync('git', args, { cwd: PROD_DIR, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).trim();
}

async function api(method, route, body) {
  const r = await fetch(SURFACE + route, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${route} → ${r.status} ${t.slice(0, 200)}`);
  try { return JSON.parse(t); } catch { return t; }
}

async function channel() {
  const raw = await api('GET', '/api/channels');
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.channels) ? raw.channels : []);
  return list.find((c) => c.cwd === CHANNEL_CWD) || null;
}

async function notify(text) {
  if (noNotice) { log(`--no-notice given, not posting:\n${text}`); return; }
  try {
    const ch = await channel();
    if (!ch) { log(`no project channel for ${CHANNEL_CWD} — notice NOT delivered:\n${text}`); return; }
    await api('POST', '/api/reply', { jobId: ch.convId, automated: true, text });
    log('notice posted to the Popty channel');
  } catch (e) { log(`notice FAILED: ${e.message}\n${text}`); }
}

// Popty's units are system units run as `popty` since job #391; scopeArgs finds out.
const { scopeArgs } = require('../lib/unit-scope.cjs');

function isActive(unit) {
  try { execFileSync('systemctl', [...scopeArgs(unit), 'is-active', '--quiet', unit]); return true; }
  catch { return false; }
}

/**
 * A unit that was cleanly `inactive` before the ship was stopped on purpose
 * (13 Dec: popty-course-builder-api stopped after the weekend build burn, then
 * started again by two ordinary ships). A ship never starts it; only an
 * explicit restart-hold request does. `failed` (a crash) is still retried.
 */
function deliberatelyStopped(unit) {
  try { execFileSync('systemctl', [...scopeArgs(unit), 'is-active', unit], { encoding: 'utf8', stdio: 'pipe' }); return false; }
  catch (e) { return String(e.stdout || '').trim() === 'inactive' ? 'inactive' : false; }
}

function restartUnit(unit) {
  // A refused restart must not end the tick here: the marker would stay put and every unit be restarted again next tick.
  try { execFileSync('systemctl', [...scopeArgs(unit), 'restart', unit], { stdio: 'pipe' }); }
  catch (e) { log(`RESTART FAILED ${unit}: ${String(e.stderr || e.message).trim().split('\n')[0]}`); return isActive(unit); }
  // Give the ExecStartPre syntax guard + startup a moment, then check it held.
  const deadline = Date.now() + 15000;
  let active = false;
  while (Date.now() < deadline) {
    if (isActive(unit)) { active = true; break; }
    execFileSync('sleep', ['1']);
  }
  return active;
}

/** The commit the process answering this unit's port loaded at start (services/shared/build-identity.cjs), or null. */
function reportedCommit(unit) {
  return new Promise((resolve) => {
    // agent:false closes the connection, so this never looks like a call in flight to builderBusy().
    const req = require('http').get({ host: '127.0.0.1', port: HEALTH_PORT[unit], path: '/health', agent: false, timeout: 5000 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => { try { resolve(JSON.parse(body).build.commit || null); } catch { resolve(null); } });
      res.on('error', () => resolve(null));
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
  });
}

/** {unit: problem} for the units whose reported commit is wrong against `head`, asking for up to `waitMs`. */
async function commitProblems(units, head, { restarted = [], waitMs = 20000 } = {}) {
  const deadline = Date.now() + waitMs;
  let graphs = null;
  const found = await Promise.all(units.filter((u) => !isBridge(u)).map(async (unit) => {
    let commit = await reportedCommit(unit);
    while (!commit && Date.now() < deadline) { await new Promise((r) => setTimeout(r, 1000)); commit = await reportedCommit(unit); }
    let changed = null;
    if (commit && commit !== head) {
      try { changed = git(['diff', '--name-only', `${commit}..${head}`]).split('\n').filter(Boolean); } catch { /* unknown commit: stale */ }
      graphs = graphs || unitGraphs(PROD_DIR);
    }
    return [unit, commitProblem(unit, { commit, head, changed, graphs, restarted: restarted.includes(unit) })];
  }));
  return Object.fromEntries(found.filter(([, p]) => p));
}

function readMark(file) {
  try { return fs.readFileSync(file, 'utf8').trim() || null; } catch { return null; }
}

function writeMark(file, value) {
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, value); }
  catch (e) { log(`could not write ${file}: ${e.message}`); }
}

function clearMark(file) {
  try { fs.unlinkSync(file); } catch { /* nothing to clear */ }
}

async function main() {
  let status;
  try {
    git(['fetch', 'origin', 'main']);
    status = git(['status', '--porcelain']);
  } catch (e) {
    log(`CANNOT-RUN: ${e.message}`);
    await notify(`Auto-deploy could not run tonight: ${e.message}. The served checkout is as stale as whenever it last ran.`);
    process.exit(2);
  }

  if (status) {
    const files = status.split('\n').slice(0, 8).join('; ');
    const digest = require('crypto').createHash('sha1').update(status).digest('hex');
    log(`SKIP: served checkout is dirty — ${files}`);
    let already = null;
    try { already = fs.readFileSync(DIRTY_MARK, 'utf8').trim(); } catch { /* first time */ }
    if (already !== digest) {
      await notify(`Auto-deploy: skipped this tick — ${PROD_DIR} has uncommitted changes (${files}). Not touching it; will pick up as soon as it's clean.`);
      try { fs.mkdirSync(path.dirname(DIRTY_MARK), { recursive: true }); fs.writeFileSync(DIRTY_MARK, digest); } catch { /* best effort */ }
    } else {
      log('same dirty state as last notice — staying quiet');
    }
    process.exit(0);
  }
  // Clean — clear any stale dirty-notice marker so the next real dirty spell notices fresh.
  try { fs.unlinkSync(DIRTY_MARK); } catch { /* nothing to clear */ }

  const before = git(['rev-parse', 'HEAD']);
  const remote = git(['rev-parse', 'origin/main']);
  let after = before;
  let commits = [];

  if (before !== remote) {
    let isAncestor = true;
    try { git(['merge-base', '--is-ancestor', before, remote]); } catch { isAncestor = false; }
    if (!isAncestor) {
      log(`DIVERGED: served checkout at ${before.slice(0, 7)} is not an ancestor of origin/main (${remote.slice(0, 7)}) — cannot fast-forward`);
      await notify(`Auto-deploy: ${PROD_DIR} has diverged from origin/main (${before.slice(0, 7)} vs ${remote.slice(0, 7)}) and cannot be fast-forwarded. This needs a human — never force-resetting a served checkout automatically.`);
      process.exit(0);
    }
  }

  const deployedSha = readMark(DEPLOYED_MARK);
  const activeBefore = Object.fromEntries(UNITS.map((u) => [u, isActive(u)]));
  const requests = readRequests();
  const stopKind = Object.fromEntries(UNITS.filter((u) => !activeBefore[u]).map((u) => [u, deliberatelyStopped(u)]).filter(([, k]) => k));
  const stoppedBefore = Object.keys(stopKind);
  // cs #556: a blanket request ("restart Popty", no --units) never starts a deliberately stopped unit —
  // 14 Dec 14:48:56Z the hold path's down-unit retry started the stopped builder with nothing to ship.
  // Only a request that NAMES the unit may start it.
  const named = new Set(requests.flatMap((r) => (Array.isArray(r.units) ? r.units : [])));
  const requested = [...new Set(requests.flatMap((r) => (Array.isArray(r.units) && r.units.length ? r.units : UNITS)))]
    .filter((u) => UNITS.includes(u) && (!stopKind[u] || named.has(u)));
  const honoured = stoppedBefore.filter((u) => !requested.includes(u));
  for (const u of honoured) log(`SPARED ${u}: ${stopKind[u]} before this tick (deliberate stop honoured)`);

  // Units still running older code than the checkout already holds: an earlier restart missed or skipped them.
  // Asked of the services themselves, because the marker only says the restarts were done.
  const tried = (() => { try { return JSON.parse(fs.readFileSync(STALE_MARK, 'utf8')); } catch { return {}; } })();
  const lagging = Object.entries(await commitProblems(UNITS.filter((u) => activeBefore[u]), before)).filter(([, p]) => p.stale);
  const stale = lagging.map(([u]) => u).filter((u) => tried[u] !== before);
  for (const [u, p] of lagging) log(`STALE ${p.text}${stale.includes(u) ? '' : ' — already restarted once for this commit, not trying again until main moves'}`);
  // A running course build holds back the course builder alone; the other units still deploy.
  const buildRunning = activeBefore[BUILDER] ? builderBusy() : null;

  // THE DRAIN GATE, before the served checkout is touched. While Popty is busy
  // the cheap question is enough: would this tick restart a running unit at
  // all? (STATIC_ONLY on the diff; the per-unit graph walk needs the new tree
  // on disk, and holding is the safe side of any doubt.) If so: no
  // fast-forward, no restart, marker untouched — next tick asks again, and
  // whatever piles up meanwhile goes out as one restart.
  const drain = workStamp.drainState({ dir: STAMP_DIR, unitActive: isActive });
  if (drain.busy) {
    let deployRestart = true;
    if (deployedSha === remote) deployRestart = false;
    else if (deployedSha) {
      try { deployRestart = restartDecision(git(['diff', '--name-only', `${deployedSha}..${remote}`]).split('\n').filter(Boolean)).restart; } catch { deployRestart = true; }
    }
    const wouldRestart = UNITS.filter((u) => (deployRestart || requested.includes(u) || stale.includes(u)) && !(u === BUILDER && buildRunning));
    const gate = gateDecision(wouldRestart, activeBefore, drain, requests);
    if (gate.hold) {
      const held = (() => { try { return JSON.parse(fs.readFileSync(HELD_MARK, 'utf8')); } catch { return null; } })();
      const since = held && held.since ? held.since : new Date().toISOString();
      const heldMin = Math.round((Date.now() - Date.parse(since)) / 60000);
      const long = Date.now() - Date.parse(since) > LONG_HOLD_MS && !(held && held.longNoticed);
      writeMark(HELD_MARK, JSON.stringify({ sha: remote, since, longNoticed: !!(held && held.longNoticed) || long }));
      // Shut the door on NEW render/apply calls while we wait (cs #433): a steady trickle can otherwise keep the
      // quiet window shut for ever (65 min on 2026-12-01). In-flight work finishes; refused calls get a retryable
      // 503 and resume on the new code. A booth hold keeps the door open — it can run for hours.
      try { if (drain.holdActive) workStamp.clearDraining({ dir: STAMP_DIR }); else workStamp.markDraining({ dir: STAMP_DIR, sha: remote }); } catch (e) { log(`draining mark failed: ${e.message}`); }
      log(`HELD ${remote.slice(0, 7)} for drain (${heldMin} min so far; served ${before.slice(0, 7)}; ${requests.length} request(s)): would restart ${gate.cutting.join(', ')} — ${drain.reasons.join('; ')}`);
      // A DOWN unit cuts nothing: retry it now, on the code already on disk.
      for (const u of UNITS.filter((x) => !activeBefore[x] && !honoured.includes(x))) log(`down-unit retry during hold: ${u} → ${restartUnit(u) ? 'active' : 'STILL DOWN'}`);
      if (!held || long) {
        await notify([
          long ? `Auto-deploy: still holding a Popty restart after ${heldMin} min — the work holding it is still running.` : 'Auto-deploy: holding a Popty restart until running work finishes (drain gate, cs #285).',
          `  would restart: ${gate.cutting.join(', ')}${before !== remote ? ` (main at ${remote.slice(0, 7)}, served ${before.slice(0, 7)})` : ''}`,
          ...drain.reasons.map((r) => `  busy: ${r}`),
          drain.holdActive
            ? 'A hold is set, so new renders still run; it goes out as ONE restart once the hold ends and Popty has been quiet 5 min. To cut in anyway: node tools/deploy/restart-hold.cjs request --now --why "<why>".'
            : 'New render/apply calls are refused (503 POPTY_RESTARTING, retry in ~2 min, nothing spent) until it goes out; it goes out as ONE restart as soon as the calls already running finish.',
        ].join('\n'));
      }
      process.exit(0);
    }
  }
  const heldMark = (() => { try { return JSON.parse(fs.readFileSync(HELD_MARK, 'utf8')); } catch { return null; } })();
  const forced = drain.busy && requests.some((r) => r.now);

  if (before !== remote) {
    log(`fast-forwarding ${before.slice(0, 7)} → ${remote.slice(0, 7)}`);
    git(['merge', '--ff-only', 'origin/main']);
    after = git(['rev-parse', 'HEAD']);
    commits = git(['log', '--oneline', `${before}..${after}`]).split('\n').filter(Boolean);
  }

  // REBUILD_FRONTEND: nothing to do here today — the Vue/Vite dashboard is a
  // Vercel SPA that deploys itself on push to main and is never served from
  // this checkout's dist/. If that changes, rebuild it here before restarting
  // the units below, not after.

  // Comparing HEAD to origin/main (the old check) only ever notices a NEW
  // commit — a restart that failed on a HEAD we've already seen went
  // unnoticed forever. Compare instead to the last HEAD we know every unit
  // came up healthy for, and re-derive what's active right now regardless.
  // What changed since the last HEAD every unit was healthy for (not just this
  // tick's fast-forward: an earlier failed restart must not be forgotten).
  // Unknown marker / unreachable commit / diff failure => restart.
  let decision = { restart: true, reason: 'no known deployed marker — restarting to be safe' };
  if (deployedSha) {
    try {
      const changed = git(['diff', '--name-only', `${deployedSha}..${after}`]).split('\n').filter(Boolean);
      // Graphs are walked on the NEW tree (just fast-forwarded): a deleted or
      // renamed path is absent from it, so unitsFor() cannot place it and
      // restarts every unit — the safe answer, by construction.
      decision = deployedSha === after ? { restart: false, units: [], reason: 'already deployed' } : restartDecision(changed, unitGraphs(PROD_DIR));
    } catch (e) { decision = { restart: true, units: UNITS.slice(), reason: `diff failed (${e.message.split('\n')[0]}) — restarting to be safe` }; }
  }
  const fromDeploy = unitsToRestart(after, deployedSha, activeBefore, decision.restart ? decision.units : false);
  const due = UNITS.filter((u) => (fromDeploy.includes(u) && !honoured.includes(u)) || requested.includes(u) || stale.includes(u));
  // Asked again here: a build may have started since the gate.
  const waiting = due.includes(BUILDER) && activeBefore[BUILDER] ? buildRunning || builderBusy() : null;
  const toRestart = due.filter((u) => !(u === BUILDER && waiting));
  if (waiting) log(`WAITING ${BUILDER}: not restarted, ${waiting}; asks again next tick`);
  if (stale.length) decision.reason += `; running older code: ${stale.join(', ')}`;
  if (requests.length) decision.reason += `; ${requests.length} restart request(s): ${requests.map((r) => `${r.by || '?'} — ${r.why || 'no reason'}`).join(' | ').slice(0, 300)}`;
  const downRetry = toRestart.length && !decision.restart && !requests.length && !stale.length;
  const spared = decision.restart || requests.length ? UNITS.filter((u) => !due.includes(u) && !honoured.includes(u)) : [];
  const honouredNote = honoured.map((u) => ` — SPARED ${u}: ${stopKind[u]} before ship (deliberate stop honoured)`).join('');
  log(`DEPLOY-DECISION ${after.slice(0, 7)}: ${toRestart.length && !downRetry ? `RESTARTING ${toRestart.join(', ')}${spared.length ? ` (spared ${spared.join(', ')})` : ''}${forced ? ' — FORCED by a --now request, drain skipped' : ''}` : (downRetry ? 'RESTARTING down unit(s) only' : 'SKIPPED restart')} — ${decision.reason}${heldMark ? ` — after a ${Math.round((Date.now() - Date.parse(heldMark.since)) / 60000)} min drain hold` : ''}${honouredNote}`);

  const activeAfter = { ...activeBefore };
  // A deliberately stopped unit counts as settled, so the marker advances and no "still down" notice fires.
  for (const u of honoured) activeAfter[u] = true;
  for (const unit of toRestart) activeAfter[unit] = restartUnit(unit);
  if (heldMark) clearMark(HELD_MARK);
  try { workStamp.clearDraining({ dir: STAMP_DIR }); } catch { /* not draining */ }
  // Requests are served once every unit they named is back up; a failed one stays queued for the retry.
  for (const r of requests) {
    const named = Array.isArray(r.units) && r.units.length ? r.units : UNITS;
    // The builder's part of a request stays queued while a build runs; the rest of it is done.
    if (waiting && named.includes(BUILDER)) { const { file, ...rest } = r; writeMark(file, JSON.stringify({ ...rest, units: [BUILDER], now: false })); continue; }
    if (named.every((u) => activeAfter[u])) { try { fs.unlinkSync(r.file); } catch { /* already gone */ } }
  }
  // Active is not enough: each service must also report the code it was just given.
  const problems = await commitProblems(UNITS.filter((u) => activeAfter[u] && !honoured.includes(u)), after, { restarted: toRestart, waitMs: toRestart.length ? 60000 : 20000 });
  if (waiting && problems[BUILDER] && problems[BUILDER].stale) delete problems[BUILDER];
  const stillStale = Object.fromEntries(Object.keys(problems).filter((u) => problems[u].stale && (toRestart.includes(u) || tried[u] === after)).map((u) => [u, after]));
  if (Object.keys(stillStale).length) writeMark(STALE_MARK, JSON.stringify(stillStale)); else clearMark(STALE_MARK);
  for (const p of Object.values(problems)) log(`FAILED ${p.text}`);
  const down = UNITS.filter((u) => !activeAfter[u]);
  const failed = UNITS.filter((u) => !activeAfter[u] || problems[u]);
  const failedText = [down.length ? `${down.join(', ')} not active` : '', ...Object.values(problems).map((p) => p.text)].filter(Boolean).join('; ');

  const newDeployedSha = nextDeployedSha(after, deployedSha, activeAfter);
  if (newDeployedSha !== deployedSha) writeMark(DEPLOYED_MARK, newDeployedSha);

  if (after === before && toRestart.length === 0 && !failed.length && !readMark(FAILED_MARK)) {
    log(`up to date and healthy at ${after.slice(0, 7)}${waiting ? `, except ${BUILDER}, waiting: ${waiting}` : ''}`);
    process.exit(0);
  }

  log(
    `${after === before ? 'no new commit' : `deployed ${before.slice(0, 7)}→${after.slice(0, 7)} (${commits.length} commit(s))`}; ` +
    `${toRestart.length ? `restarted ${toRestart.join(', ')}` : 'no restart needed'}; failed=${failedText || 'none'}`
  );

  // Dedup the "still down" notice on the failing SET, not on the tick — a
  // unit that stays down for an hour gets one line, not thirty.
  const failedDigest = failed.slice().sort().join(',');
  const lastFailedDigest = readMark(FAILED_MARK);
  if (failed.length) {
    if (failedDigest !== lastFailedDigest) {
      writeMark(FAILED_MARK, failedDigest);
      const lines = after === before
        ? [`Auto-deploy: at ${after.slice(0, 7)}, ${failedText}. Needs a look now, not tomorrow.`]
        : [
            `Auto-deploy: origin/main advanced (${before.slice(0, 7)} → ${after.slice(0, 7)}, ${commits.length} commit${commits.length === 1 ? '' : 's'}). Served checkout fast-forwarded.`,
            ...commits.slice(0, 10).map((c) => `  ${c}`),
            '',
            `This deploy did NOT fully take: ${failedText}. Needs a look now, not tomorrow. A unit that is down is retried every tick; one running old code is retried when main next moves.`,
          ];
      await notify(lines.join('\n'));
    } else {
      log(`same failing set (${failedDigest}) as last notice — retried quietly`);
    }
  } else {
    if (lastFailedDigest) clearMark(FAILED_MARK);
    // Notice only when a service actually restarted (design-sweep row 10, cs #621:
    // 218 notices in 7 days, most restarting nothing). A static-only deploy keeps
    // its log line above and posts nothing; failure and recovery notices are untouched.
    if (after !== before && !toRestart.length) {
      log(`static-only deploy ${after.slice(0, 7)} — no service restarted, no notice posted`);
    } else if (after !== before) {
      const lines = [
        `Auto-deploy: origin/main advanced (${before.slice(0, 7)} → ${after.slice(0, 7)}, ${commits.length} commit${commits.length === 1 ? '' : 's'}). Served checkout fast-forwarded.`,
        ...commits.slice(0, 10).map((c) => `  ${c}`),
        '',
        `${toRestart.join(', ')} restarted and active${spared.length ? `; ${spared.join(', ')} spared (no changed file in their require graph)` : ''}.`,
        ...(waiting ? [`${BUILDER} is still on its old code: ${waiting}. It restarts when that ends.`] : []),
      ];
      await notify(lines.join('\n'));
    } else if (lastFailedDigest) {
      await notify(`Auto-deploy: ${lastFailedDigest} healthy again at ${after.slice(0, 7)}. All clear.`);
    }
  }

  process.exit(failed.length ? 2 : 0);
}

/*
 * --replay "<git --since>" : dry run. Walks first-parent history of origin/main
 * and prints, per commit, what the deploy would have done. Per-commit is the
 * worst case — a real tick batches commits, so it restarts no more often.
 */
function replay (since) {
  const shas = git(['log', '--first-parent', '--reverse', `--since=${since}`, '--format=%h', 'origin/main']).split('\n').filter(Boolean);
  // Graphs come from the checkout as it stands, not from each historical
  // tree: close enough for a dry run, and any file history names that the
  // current tree lacks lands on restart-all, the conservative side.
  const graphs = unitGraphs(PROD_DIR);
  let before = 0, after = 0, commitsRestarting = 0;
  for (const sha of shas) {
    const files = git(['diff', '--name-only', `${sha}^1`, sha]).split('\n').filter(Boolean);
    const old = restartDecision(files);
    const d = restartDecision(files, graphs);
    if (old.restart) before += UNITS.length;
    after += d.units.length;
    if (d.restart) commitsRestarting++;
    const mark = d.restart ? (d.units.length === UNITS.length ? 'RESTART-ALL' : `RESTART ${d.units.map((u) => u.replace('popty-', '')).join('+')}`) : 'skip';
    process.stdout.write(`${sha} ${mark.padEnd(34)} ${git(['log', '-1', '--format=%s', sha]).slice(0, 60)} :: ${d.reason.slice(0, 160)}\n`);
  }
  process.stdout.write(`\n${shas.length} commit(s): ${commitsRestarting} would restart something, ${shas.length - commitsRestarting} skipped; unit restarts ${before} before #96 → ${after} after\n`);
}

/** --check: read only. Which commit each service runs against the served checkout, and whether a build is running. */
async function check () {
  const head = git(['rev-parse', 'HEAD']);
  const active = UNITS.filter(isActive);
  const problems = await commitProblems(active, head, { waitMs: 5000 });
  process.stdout.write(`served checkout: ${head.slice(0, 7)}\n`);
  for (const u of UNITS) {
    const commit = active.includes(u) && !isBridge(u) ? await reportedCommit(u) : null;
    process.stdout.write(`${u}: ${!active.includes(u) ? 'not running' : isBridge(u) ? 'a bridge, runs no code here' : problems[u] ? `WRONG — ${problems[u].text}` : `ok, runs ${commit ? commit.slice(0, 7) : '?'}`}\n`);
  }
  if (active.includes(BUILDER)) process.stdout.write(`course build: ${builderBusy() || 'none running'}\n`);
  process.exit(Object.keys(problems).length ? 2 : 0);
}

if (require.main === module) {
  const i = process.argv.indexOf('--replay');
  if (i > 0) replay(process.argv[i + 1] || 'midnight'); else if (process.argv.includes('--check')) check(); else main();
}

module.exports = { allActive, unitsToRestart, nextDeployedSha, restartDecision, unitGraphs, gateDecision, commitProblem, STATIC_ONLY, UNITS, UNIT_ENTRY, SYNTAX_GATE };
