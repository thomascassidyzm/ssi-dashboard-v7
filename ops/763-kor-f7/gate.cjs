// cs #763·AS: copied from #755·AS, self-filter -763-.
// cs #755·AS: copied from #360·AQ, self-filter -755-.
// cs #360·AQ (copied from #344·AQ, self-filter changed; #344 copied from #325; #325 copied from #307·AO; #307·AO copied from #200, only the self-filter changed; #200 copied unchanged from ops/966-ita-cant/gate.cjs, #973): Kai's writer cap (2 Dec) — at most 3 jobs write to the SSi DB at once; pause while the load gate is red.
// Same test as #894's split.cjs waitTurn (branch cs/894-apply-ita-for-eng-20-long-lego-s): active cs-long-* writer units
// other than this job's, plus the db-load-governor recorder reading. Prints one line; exit 0 = open, 1 = wait.
const { execFileSync } = require('child_process'); const path = require('path')
let out = ''; try { out = execFileSync('systemctl', ['--user', 'list-units', '--state=active', '--no-legend', '--plain', 'cs-long-*'], { encoding: 'utf8' }) } catch {}
const w = out.split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((u) => u && /\.service$/.test(u) && !/-(763)-/.test(u) && /apply|render|rerec|re-rec|fill|band|night-run|writer|changeset|splits/i.test(u))
let red = null
try { const g = require(path.join(__dirname, '../../services/shared/db-load-governor.cjs')).fromRecorder(); red = !g || !g.ok || g.learnerWaiting >= 2 || g.learnerSlow >= 3 ? (g ? JSON.stringify(g) : 'no reading') : null } catch (e) { red = 'no reading: ' + e.message }
console.log(`writers ${w.length} [${w.join(' ')}]${red ? ' load RED ' + red : ' load ok'}`)
process.exit(w.length < 3 && !red ? 0 : 1)
