// cs #972 srp_for_eng: one render per (role,text) via POST :3470/api/audio/render, cap 10,000 chars, no retries.
const fs = require('fs'), path = require('path')
const dir = __dirname, jobs = JSON.parse(fs.readFileSync(path.join(dir, 'renders.json'), 'utf8'))
const outF = path.join(dir, 'render-results.json')
const done = fs.existsSync(outF) ? JSON.parse(fs.readFileSync(outF, 'utf8')) : []
const CAP = 10000
;(async () => {
  let spent = done.reduce((a, r) => a + (r.ans?.charsSpent || 0), 0)
  for (const j of jobs) {
    if (done.find(r => r.role === j.role && r.text === j.text)) continue
    if (spent + j.text.length > CAP) { console.log('CAP STOP at', spent); break }
    const res = await fetch('http://localhost:3470/api/audio/render', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'kai-srp' },
      body: JSON.stringify({ courseCode: 'srp_for_eng', role: j.role, text: j.text, purpose: 'kai-srp cs #972 clitic/zelim fix (Kai yes 17 Dec 12:13Z)' }) })
    let ans; try { ans = await res.json() } catch (e) { ans = { ok: false, error: 'non-json ' + res.status } }
    spent += ans.charsSpent || 0
    done.push({ ...j, status: res.status, ans })
    fs.writeFileSync(outF, JSON.stringify(done, null, 1))
    console.log(res.status, j.role, ans.ok, ans.source, ans.code || '', 'spent', spent, j.text)
    if (!ans.ok && ['DAILY_TOTAL_CAP', 'REPEAT', 'NOT_IN_CHAIN'].includes(ans.code) || res.status === 402) { console.log('REFUSED — stop'); break }
    await new Promise(r => setTimeout(r, 1500))
  }
  console.log('TOTAL spent', spent)
})()
