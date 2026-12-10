// cs #618·AT: voice kor_for_eng link-2 rows via Popty's API only — POST /api/audio/render (library first, one call, never retried)
// then POST /api/production/kor_for_eng/link-clip (fill-only, text-checked). No DB access. argv: <from> <to> (row slice of rows.json)
const fs = require('fs'); const U = 'http://localhost:3470', H = { 'Content-Type': 'application/json', 'x-agent-id': 'kai-618 (cs #618·AT)' };
const rows = JSON.parse(fs.readFileSync(__dirname + '/rows.json')).slice(+process.argv[2], +process.argv[3]);
const log = fs.createWriteStream(__dirname + '/voice-log.jsonl', { flags: 'a' });
const post = async (p, b) => { try { const r = await fetch(U + p, { method: 'POST', headers: H, body: JSON.stringify(b), signal: AbortSignal.timeout(180000) }); return { s: r.status, b: await r.json().catch(() => ({})) } } catch (e) { return { s: 0, b: { error: String(e.cause?.code || e.name) } } } };
(async () => {
  for (const r of rows) for (const [role, text] of [['known', r.known], ['target1', r.target], ['target2', r.target]]) {
    const a = await post('/api/audio/render', { courseCode: 'kor_for_eng', role, text, knownText: r.known, purpose: 'cs #618·AT kor_for_eng d/eb0b9048 link 3: voice link-2 rows' });
    const rec = { id: r.id, role, text, status: a.s, ok: !!a.b.ok, source: a.b.source, audioId: a.b.audioId, chars: a.b.charsSpent || 0, code: a.b.code };
    if (a.s === 200 && a.b.ok) { const l = await post('/api/production/kor_for_eng/link-clip', { links: [{ phraseId: r.id, role, audioId: a.b.audioId }] }); rec.linkStatus = l.s; rec.linked = l.b.linked; if (l.s !== 200) rec.linkAnswer = JSON.stringify(l.b).slice(0, 200) }
    else rec.answer = JSON.stringify(a.b).slice(0, 300);
    log.write(JSON.stringify(rec) + '\n'); console.log(JSON.stringify(rec));
    if (a.s === 402 || ['DAILY_TOTAL_CAP'].includes(a.b.code)) { console.log('STOP: budget refusal'); process.exit(4) }
    if (a.s === 503) { console.log('STOP: Popty restarting'); process.exit(5) }
  }
})();
