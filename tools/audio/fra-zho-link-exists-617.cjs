#!/usr/bin/env node
'use strict';
// cs #617: finish #753·AS — the 129 fra_for_zho texts its render refused EXISTS_IN_LANGUAGE get their EXISTING clips
// linked (zero characters) through Popty's link-clip route. Input: #753's evidence render-run.json (refused items +
// the route's `existing` clip list). LIVE PRECHECK: only slots that are EMPTY now and whose live text equals the refused
// text are touched (fill-only; link-clip itself enforces words + cast voice). Each slot tries the candidate clips in
// order, dry-run first; the first the route accepts is linked. Refusals are reported, never routed around.
// Usage: node tools/audio/fra-zho-link-exists-617.cjs [--go] [--role=known|target1]
const fs = require('fs'), path = require('path');
const POPTY = process.env.POPTY_URL || 'http://localhost:3470';
const GO = process.argv.includes('--go');
const ROLE = (process.argv.find((a) => a.startsWith('--role=')) || '').slice(7) || null; // e.g. --role=known
const EV = path.join(process.env.HOME, 'ssi-evidence/fra-zho-fix-753/render-run.json');
const OUT = path.join(process.env.HOME, 'ssi-evidence/fra-zho-link-617');
const post = async (body) => { const r = await fetch(`${POPTY}/api/production/fra_for_zho/link-clip`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': 'job-617-kai-watson' }, body: JSON.stringify(body) }); return { http: r.status, ...(await r.json()) }; };
(async () => {
  const refused = JSON.parse(fs.readFileSync(EV, 'utf8')).results.filter((x) => x.r && x.r.code === 'EXISTS_IN_LANGUAGE' && (!ROLE || x.role === ROLE));
  const j = await (await fetch(`${POPTY}/api/production/fra_for_zho/seeds`)).json();
  const rows = [];
  for (const s of j.seeds) for (const l of s.legos || []) { rows.push({ kind: 'lego', key: { legoId: l.lego_id }, row: l }); for (const p of l.basket_phrases || []) rows.push({ kind: 'phrase', key: { phraseId: p.id }, row: p }); }
  const slots = [];
  for (const it of refused) {
    const field = it.role === 'known' ? 'known_text' : 'target_text';
    const roles = it.role === 'known' ? ['known'] : ['target1', 'target2'];
    for (const r of rows) {
      if (r.row[field] !== it.text) continue;
      for (const role of roles) if (!r.row[`${role}_audio_id`]) slots.push({ ...r.key, role, text: it.text, cands: it.r.existing.map((e) => e.audioId), from: it.id });
    }
  }
  console.log(`refused texts ${refused.length}, empty live slots ${slots.length}, mode ${GO ? 'LINK' : 'DRY-RUN'}`);
  // Batched (one request per candidate round), so Popty sees a handful of requests, not hundreds.
  const res = slots.map((s) => ({ ...s, linked: null, why: [] }));
  const maxC = Math.max(0, ...slots.map((s) => s.cands.length));
  for (let k = 0; k < maxC; k++) {
    const all = res.filter((r) => !r.linked && r.cands[k]);
    for (let c = 0; c < all.length; c += 10) { const open = all.slice(c, c + 10);
    const mk = (r) => { const o = { role: r.role, audioId: r.cands[k] }; if (r.phraseId) o.phraseId = r.phraseId; else o.legoId = r.legoId; return o; };
    const d = await post({ links: open.map(mk), dryRun: true });
    if (!d.results) { console.log('route answer', JSON.stringify(d).slice(0, 300)); continue; }
    const pass = [];
    d.results.forEach((x, i) => { if (x.ok) pass.push(open[i]); else open[i].why.push(`${open[i].cands[k]}: ${x.code || ''} ${(x.error || '').slice(0, 200)}`); });
    if (pass.length && GO) {
      const w = await post({ links: pass.map(mk), dryRun: false });
      console.log('round', k, 'write', w.http, 'linked', w.linked, w.code || '');
      (w.results || []).forEach((x, i) => { if (x.ok) pass[i].linked = pass[i].cands[k]; else pass[i].why.push(`write ${x.code} ${(x.error || '').slice(0, 200)}`); });
    } else pass.forEach((r) => { r.linked = r.cands[k]; });
    console.log('round', k, 'chunk', c, 'pass', pass.length, '/', open.length);
  } }
  const ok = res.filter((r) => r.linked).length;
  console.log({ slots: res.length, linked_or_would: ok, left: res.length - ok });
  const textsCovered = new Set(res.filter((r) => r.linked).map((r) => r.text));
  console.log('refused texts with no empty live slot:', refused.filter((x) => !res.some((r) => r.text === x.text)).length, '; texts with a link:', textsCovered.size);
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, GO ? 'link-run.json' : 'dryrun.json'), JSON.stringify(res, null, 1));
})();
