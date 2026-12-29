/*
 * popty-units.cjs — the units a Popty deploy restarts, on THIS machine; the one list for
 * auto-deploy-prod.cjs and restart-hold.cjs.
 *
 * On hetzner-1 `popty-course-builder-api` is only a socket bridge on :3471; the course builder itself is
 * `popty-course-builder-api-backend`. Restarting the bridge "succeeded" from 25 to 29 Dec 2026 while the builder
 * kept running 25 Dec code. So where a -backend unit is installed, that is the builder.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { scopeArgs } = require('../lib/unit-scope.cjs');

const SYSTEM_DIR = process.env.UNIT_SCOPE_SYSTEM_DIR || '/etc/systemd/system';
const BRIDGE = 'popty-course-builder-api';
const BACKEND = `${BRIDGE}-backend`;
const BUILDER = fs.existsSync(path.join(SYSTEM_DIR, `${BACKEND}.service`)) ? BACKEND : BRIDGE;
const UNITS = ['popty-production-api', BUILDER, 'popty-phase8-audio'];
// The port people reach each service on. AUTO_DEPLOY_HEALTH_PORTS (JSON, by unit) is for a stubbed run.
const HEALTH_PORT = { 'popty-production-api': 3470, [BUILDER]: 3471, 'popty-phase8-audio': 3465, ...JSON.parse(process.env.AUTO_DEPLOY_HEALTH_PORTS || '{}') };

/** The unit a request means: the builder's old name is the backend where there is one. */
const unitFor = (name) => (name === BRIDGE ? BUILDER : name);

const show = (unit, prop) => execFileSync('systemctl', [...scopeArgs(unit), 'show', unit, '-p', prop, '--value'], { encoding: 'utf8' }).trim();

/** A socket bridge runs no Popty code: what answers its port is another unit, or another machine (watson-1). */
function isBridge (unit) {
  try { return show(unit, 'ExecStart').includes('systemd-socket-proxyd'); } catch { return false; }
}

/**
 * Why the course builder must not be restarted now, or null. Two signs of work:
 *   - any other process in its cgroup. Builds and redos are spawned from it and stay in the cgroup, even across a
 *     restart (KillMode=process). A restart leaves such a build alive but it can stop saving (slk_for_eng, 1 Dec 2026).
 *   - an open connection on its port: a call in flight, which is all a build driven from outside shows.
 * Cannot tell = busy. Names only the process, never its command line: a build's carries an account token.
 */
function builderBusy (unit = BUILDER) {
  try {
    const main = show(unit, 'MainPID');
    const cgroup = show(unit, 'ControlGroup');
    if (!cgroup) throw new Error(`${unit} has no cgroup`);
    const root = process.env.AUTO_DEPLOY_CGROUP_ROOT || '/sys/fs/cgroup';
    const others = fs.readFileSync(path.join(root, cgroup, 'cgroup.procs'), 'utf8').split('\n').filter((p) => p && p !== main);
    if (others.length) {
      const name = (p) => { try { return fs.readFileSync(`/proc/${p}/comm`, 'utf8').trim(); } catch { return '?'; } };
      return `a course build or redo is running (${others.slice(0, 4).map((p) => `${name(p)} ${p}`).join(', ')}${others.length > 4 ? ` +${others.length - 4} more` : ''})`;
    }
    const calls = execFileSync('ss', ['-Htn', 'state', 'established', `( sport = :${HEALTH_PORT[unit]} )`], { encoding: 'utf8' }).split('\n').filter(Boolean).length;
    return calls ? `${calls} call(s) open on :${HEALTH_PORT[unit]}` : null;
  } catch (e) { return `cannot tell whether a build is running (${e.message.split('\n')[0]})`; }
}

module.exports = { UNITS, BUILDER, BRIDGE, HEALTH_PORT, unitFor, isBridge, builderBusy };
