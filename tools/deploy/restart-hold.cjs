#!/usr/bin/env node
/*
 * restart-hold.cjs — the ONE way to ask for, or hold off, a Popty restart on
 * watson-1 (cs #285). Never `systemctl restart popty-*` by hand: that cuts
 * whatever render or apply is mid-run (2026-12-01: three restarts cut Kai's
 * cs #198 Sinhala band).
 *
 *   node tools/deploy/restart-hold.cjs request --why "<why>" [--units popty-production-api,...] [--now]
 *       Queue a restart. The auto-deploy tick (every 2 min) runs it once Popty is
 *       quiet — no render/apply call for 5 min and no hold — and every request
 *       pending at that moment is folded into ONE restart, together with any
 *       merged commits. --now skips the drain wait (cuts running work; say why).
 *       A running course build is never cut, --now or not: the course builder's restart
 *       waits for it, or stop the build first through Popty's own stop route.
 *   node tools/deploy/restart-hold.cjs hold <name> --reason "<why>" (--for 90m | --while-unit <systemd unit>)
 *       Hold restarts for work no route can see (a recordist in the booth). Ends
 *       at --for, or the moment the named unit stops. One of the two is required.
 *   node tools/deploy/restart-hold.cjs release <name>
 *   node tools/deploy/restart-hold.cjs status
 */
const fs = require('fs');
const path = require('path');
const { STAMP_DIR, drainState, writeJson, readDraining } = require('../../services/shared/work-stamp.cjs');

const DIR = process.env.POPTY_WORK_STAMP_DIR || STAMP_DIR;
const REQ_DIR = path.join(DIR, 'requests');
const HOLD_DIR = path.join(DIR, 'holds');
const { UNITS, unitFor } = require('./popty-units.cjs');

function flag (args, name) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; }
function duration (s) {
  const m = /^(\d+)\s*(m|h)$/.exec(String(s || ''));
  if (!m) throw new Error(`--for wants e.g. 90m or 3h, got "${s}"`);
  return Number(m[1]) * (m[2] === 'h' ? 3600e3 : 60e3);
}
function unitActive (unit) {
  const { execFileSync } = require('child_process');
  for (const scope of [['--user'], []]) {
    try { execFileSync('systemctl', [...scope, 'is-active', '--quiet', unit]); return true; } catch { /* try the other scope */ }
  }
  return false;
}
function readAll (dir) {
  try { return fs.readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => ({ file: n, ...JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')) })); } catch { return []; }
}

function main (argv) {
  const [cmd, ...args] = argv;
  const by = process.env.CS_JOB_LABEL || process.env.USER || 'unknown';
  if (cmd === 'request') {
    const why = flag(args, '--why');
    if (!why) throw new Error('request needs --why "<reason>"');
    const asked = flag(args, '--units');
    const units = [...new Set((asked || UNITS.join(',')).split(',').map((u) => unitFor(u.trim())).filter(Boolean))];
    const bad = units.filter((u) => !UNITS.includes(u));
    if (bad.length) throw new Error(`unknown unit(s) ${bad.join(', ')} — one of ${UNITS.join(', ')}`);
    // No --units = no names in the file: a blanket request must not start a unit stopped on purpose (cs #556).
    const req = { why, units: asked ? units : null, now: args.includes('--now'), by, at: new Date().toISOString() };
    const file = path.join(REQ_DIR, `${Date.now()}-${process.pid}.json`);
    writeJson(file, req);
    console.log(`queued: restart ${units.join(', ')}${req.now ? ' NOW (drain skipped)' : ' once Popty is quiet'} — the auto-deploy tick runs it within ~2 min of that. ${file}`);
    return 0;
  }
  if (cmd === 'hold') {
    const name = args[0];
    if (!name || name.startsWith('--')) throw new Error('hold needs a name');
    const reason = flag(args, '--reason');
    const forS = flag(args, '--for');
    const unit = flag(args, '--while-unit');
    if (!reason) throw new Error('hold needs --reason');
    if (!forS && !unit) throw new Error('hold needs --for <90m|3h> or --while-unit <unit> — an open-ended hold would stop every deploy');
    const hold = { reason, by, at: new Date().toISOString(), until: forS ? new Date(Date.now() + duration(forS)).toISOString() : null, unit: unit || null };
    writeJson(path.join(HOLD_DIR, `${name.replace(/[^\w.-]/g, '_')}.json`), hold);
    console.log(`hold "${name}" set: ${reason}${hold.unit ? ` — while ${hold.unit} runs` : ''}${hold.until ? ` — until ${hold.until}` : ''}`);
    return 0;
  }
  if (cmd === 'release') {
    const name = String(args[0] || '').replace(/[^\w.-]/g, '_');
    try { fs.unlinkSync(path.join(HOLD_DIR, `${name}.json`)); console.log(`hold "${name}" released`); } catch { console.log(`no hold "${name}"`); }
    return 0;
  }
  if (cmd === 'status') {
    const d = drainState({ dir: DIR, unitActive });
    console.log(d.busy ? `BUSY — restarts wait:\n  ${d.reasons.join('\n  ')}` : 'QUIET — a restart would run on the next tick');
    const dr = readDraining({ dir: DIR });
    if (dr) console.log(`DRAINING since ${dr.since} for ${String(dr.sha || '?').slice(0, 9)}: new render/apply calls get 503 POPTY_RESTARTING; only in-flight work holds the restart`);
    const reqs = readAll(REQ_DIR);
    console.log(reqs.length ? `${reqs.length} restart request(s) pending:\n  ${reqs.map((r) => `${r.at} ${r.by}: ${(r.units || ['all']).join('+')}${r.now ? ' NOW' : ''} — ${r.why}`).join('\n  ')}` : 'no restart requests pending');
    return 0;
  }
  console.error(fs.readFileSync(__filename, 'utf8').split('*/')[0]);
  return 2;
}

if (require.main === module) {
  try { process.exit(main(process.argv.slice(2))); } catch (e) { console.error(`restart-hold: ${e.message}`); process.exit(2); }
}
module.exports = { main, REQ_DIR, HOLD_DIR };
