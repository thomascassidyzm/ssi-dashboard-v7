// cs #316 (copied from ops/313, own-unit filter 313→316; originally from ops/966-ita-cant/gate.cjs): Kai's writer cap (2 Dec) — at most 3 jobs write to the SSi DB at once; pause while the load gate is red.
// Same test as #894's split.cjs waitTurn (branch cs/894-apply-ita-for-eng-20-long-lego-s): active cs-long-* writer units
// other than this job's, plus the db-load-governor recorder reading. Prints one line; exit 0 = open, 1 = wait.
const { execFileSync } = require('child_process'); const path = require('path')
let out = ''; try { out = execFileSync('systemctl', ['--user', 'list-units', '--state=active', '--no-legend', '--plain', 'cs-long-*'], { encoding: 'utf8' }) } catch {}
const w = out.split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((u) => u && /\.service$/.test(u) && !/316/.test(u) && /apply|render|rerec|re-rec|fill|band|night-run|writer|changeset|splits/i.test(u))
let red = null
try { const g = require(path.join(__dirname, '../../services/shared/db-load-governor.cjs')).fromRecorder(); red = !g || !g.ok || g.learnerWaiting >= 2 || g.learnerSlow >= 3 ? (g ? JSON.stringify(g) : 'no reading') : null } catch (e) { red = 'no reading: ' + e.message }
console.log(`writers ${w.length} [${w.join(' ')}]${red ? ' load RED ' + red : ' load ok'}`)
process.exit(w.length < 3 && !red ? 0 : 1)
