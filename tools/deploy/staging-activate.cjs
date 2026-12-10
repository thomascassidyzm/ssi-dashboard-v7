#!/usr/bin/env node
/*
 * staging-activate.cjs — the ONE way to put origin/deploy/staging into the running
 * Popty STAGING units (cs #635). restart-hold.cjs serves production units only;
 * before this, a merge to deploy/staging sat in git while ~/wt-staging and :3490
 * kept serving the old commit.
 *
 *   node tools/deploy/staging-activate.cjs [--repo ~/wt-staging] [--wait 30m] [--dry-run]
 *
 * Steps: refuse a dirty staging tree; fetch; refuse anything but a true
 * fast-forward to origin/deploy/staging; wait for the drain gate to read QUIET
 * (work-stamp.drainState — the staging API stamps into the same file as prod, so
 * this is conservative: any render, apply, booth take or hold anywhere holds it);
 * fast-forward; restart popty-staging-api (and popty-staging-phase8 only if it
 * was running); then read /health on :3490 until build.sha is the new HEAD.
 * It never writes draining.json: that file is shared with production and would
 * 503 prod's renders. It never touches a production unit.
 */
const { execFileSync } = require('child_process');
const path = require('path');
const os = require('os');
const { drainState } = require('../../services/shared/work-stamp.cjs');

const API_UNIT = 'popty-staging-api';
const OPTIONAL_UNITS = ['popty-staging-phase8'];
const BRANCH = 'deploy/staging';

function flag (args, name) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; }
function minutes (s) { const m = /^(\d+)m$/.exec(String(s || '0m')); if (!m) throw new Error(`--wait wants e.g. 30m, got "${s}"`); return Number(m[1]) * 60e3; }
const git = (repo, ...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim();
const unitActive = (u) => { try { execFileSync('systemctl', ['--user', 'is-active', '--quiet', u]); return true; } catch { return false; } };
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Pure: may this tree be fast-forwarded to target? */
function plan ({ dirty, branch, head, target, isAncestor }) {
  if (dirty) return { go: false, why: 'staging tree has uncommitted changes — never touched' };
  if (branch !== BRANCH) return { go: false, why: `staging tree is on ${branch}, not ${BRANCH}` };
  if (head === target) return { go: false, done: true, why: `already at ${target.slice(0, 9)}` };
  if (!isAncestor) return { go: false, why: `${head.slice(0, 9)} is not an ancestor of origin/${BRANCH} — not a fast-forward` };
  return { go: true };
}

async function health (port) {
  try { const r = await fetch(`http://localhost:${port}/health`, { signal: AbortSignal.timeout(5000) }); return await r.json(); } catch { return null; }
}

async function main (argv) {
  const repo = flag(argv, '--repo') || path.join(os.homedir(), 'wt-staging');
  const waitMs = minutes(flag(argv, '--wait') || '30m');
  const dry = argv.includes('--dry-run');
  git(repo, 'fetch', '-q', 'origin', BRANCH);
  const head = git(repo, 'rev-parse', 'HEAD');
  const target = git(repo, 'rev-parse', `origin/${BRANCH}`);
  let isAncestor = true;
  try { execFileSync('git', ['-C', repo, 'merge-base', '--is-ancestor', head, target]); } catch { isAncestor = false; }
  const p = plan({ dirty: git(repo, 'status', '--porcelain', '--untracked-files=no') !== '', branch: git(repo, 'rev-parse', '--abbrev-ref', 'HEAD'), head, target, isAncestor });
  if (!p.go) { console.log(`staging-activate: ${p.why}`); if (!p.done) return 3; }
  if (p.go) {
    const deadline = Date.now() + waitMs;
    for (;;) {
      const d = drainState({ unitActive });
      if (!d.busy) break;
      if (Date.now() > deadline) { console.log(`staging-activate: still BUSY after wait — nothing changed:\n  ${d.reasons.join('\n  ')}`); return 4; }
      console.log(`busy, waiting: ${d.reasons[0]}`); sleep(60e3);
    }
    if (dry) { console.log(`dry run: would fast-forward ${head.slice(0, 9)} → ${target.slice(0, 9)} and restart ${API_UNIT}`); return 0; }
    git(repo, 'merge', '--ff-only', '-q', target);
    const units = [API_UNIT, ...OPTIONAL_UNITS.filter(unitActive)];
    execFileSync('systemctl', ['--user', 'restart', ...units]);
    console.log(`fast-forwarded ${head.slice(0, 9)} → ${target.slice(0, 9)}; restarted ${units.join(', ')}`);
  }
  for (let i = 0; i < 24; i++) {
    const h = await health(3490);
    const sha = h && h.build && h.build.commit;
    if (sha === target) { console.log(`SERVED: :3490 /health build ${sha}`); return 0; }
    await new Promise((r) => setTimeout(r, 5000));
  }
  console.log('staging-activate: :3490 did not report the new build within 2 min'); return 5;
}

if (require.main === module) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(`staging-activate: ${e.message}`); process.exit(2); });
module.exports = { plan };
