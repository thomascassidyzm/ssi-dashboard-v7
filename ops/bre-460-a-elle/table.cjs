#!/usr/bin/env node
'use strict';
// cs #464: writes ops/bre-460-a-elle/table.md — the before/after of the French known side for the 10 seeds applied
// under Kai's 30 Nov rulings. "Before" = the French the #345 plan had for the same Breton row (commit given as argv[2]);
// "after" = this branch's authored French. Rows are matched by LEGO id + Breton text. Old live rows (pre-rebuild) are
// listed per seed from the live read given as argv[3].
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const T = require(path.join(ROOT, 'tools/course-optimization/bre-rebuild-374.cjs'));
const [baseSha, liveFile] = process.argv.slice(2);
const SEEDS = [20, 21, 52, 53, 136, 176, 177, 241, 242, 244];
// old plan: parse the author files at baseSha
function parseAt(sha) {
  const files = execFileSync('git', ['ls-tree', '--name-only', '-r', sha, 'ops/bre-rebuild-345/', 'ops/bre-rebuild-374/author/'], { cwd: ROOT }).toString().split('\n').filter((f) => /(pilot-\d.*|author\/.*)\.txt$/.test(f));
  const m = new Map(); let seed = null, lego = 0;
  for (const f of files) for (const raw of execFileSync('git', ['show', `${sha}:${f}`], { cwd: ROOT }).toString().split('\n')) {
    const line = raw.trim(); if (!line || line.startsWith('#') || line.startsWith('N ')) continue;
    if (line.startsWith('@')) { seed = Number(line.slice(1)); lego = 0; continue; }
    const kind = line.split(' ')[0], parts = line.slice(kind.length + 1).split('|').map((x) => x.trim());
    if (kind === 'L' || kind === 'L-') lego++;
    m.set(`${seed}|${lego}|${kind.replace('*', '')}|${parts[0]}`, parts[1]);
  }
  return m;
}
const old = parseAt(baseSha);
const { seeds, pairs } = T.parse();
const pairsOld = JSON.parse(execFileSync('git', ['show', `${baseSha}:ops/bre-rebuild-345/pairs-1-300.json`], { cwd: ROOT }));
const live = liveFile ? JSON.parse(fs.readFileSync(liveFile)) : null;
const why = (k) => { const w = []; if (/à lui/.test(k)) w.push('"à lui": S0016L01 il veut, component dezhañ = à lui'); if (/à elle/.test(k)) w.push('"à elle": S0017L01 elle veut, component dezhi = à elle'); if (/\bs'il\b/.test(k)) w.push('"il": S0016L01'); if (/\belle\b/.test(k.replace(/à elle/g, ''))) w.push('"elle": S0017L01'); return w.join('; '); };
const how = (k, t) => /à lui/.test(k) ? 'à lui (his / to him)' : /à elle/.test(k) ? 'à elle (her / to her)' : /\bs'il\b/.test(k) ? "s'il clause (him)" : /\belle\b/.test(k) ? 'elle clause (her)' : '';
const gendered = (t) => /\b(e|he|hec'h|d'e)\b|dezhañ|dezhi|digantañ|diganti|e vignon|e anv/.test(' ' + t.toLowerCase() + ' ');
let md = `# bre_for_fra: his/her shown in the French — seeds 20, 21, 52, 53, 136, 176, 177, 241, 242 + 244 (cs #464, 30 Nov)\n\n`;
md += `Kai's rulings of 30 Nov 10:33Z and 10:38Z: no parentheses; context added on her lines AND his lines; seed 244 in scope. `;
md += `Each seed went live in one transaction (the #345 rebuild of that seed, with this French). French cue slots in this course carry no audio: 0 characters, nothing silenced.\n\n`;
md += `Every added word is "à lui" or "à elle". They are the only additions that leave the Breton exactly as planned (a new noun, clause or adjective would change the Breton), and both were taught as known-side glosses in seeds 16 and 17: S0016L01 *il veut* = fellout a ra **dezhañ** (dezhañ = à lui), and S0017L01 *elle veut* = fellout a ra **dezhi** (dezhi = à elle). Where a sentence already has its own *il*/*elle* clause that names the person (136's "parce qu'elle est mon amie", 176's "s'il…", 177's "où elle veut…"), that clause is the context and nothing was added.\n\n`;
md += `## Seed sentences\n\n| seed | Breton | French before (live) | French planned (#345) | French after (live now) | how the gender is shown |\n|---|---|---|---|---|---|\n`;
for (const n of SEEDS) { const p = pairs[n], po = pairsOld.find((r) => r.seed === n); md += `| ${n} | ${p.proposed_breton} | ${p.current_french} | ${po.proposed_french} | **${p.proposed_french}** | ${how(p.proposed_french) || (n === 244 ? 'no possessive (ZUT fix: see seed 244 below)' : '')} |\n`; }
md += `\n## Every LEGO and phrase whose French changed from the plan\n\n| row id | seed | Breton target | French before (plan) | French after (live) | how the gender is shown | why the added word is already taught |\n|---|---|---|---|---|---|---|\n`;
const chk = JSON.parse(fs.readFileSync(path.join(ROOT, 'ops/bre-rebuild-374/check.json')));
const drop = new Set(chk.dropped.map((d) => `${d.lego}|${d.target}`));
let changed = 0, unchangedGendered = [];
for (const n of SEEDS) {
  const s = seeds.get(n); const r = T.rowsFor(s, drop);
  for (const l of s.legos) {
    const lr = r.legoRows.find((x) => x.lego_index === l.idx);
    const oldK = old.get(`${n}|${l.idx}|L|${l.target}`) ?? old.get(`${n}|${l.idx}|L-|${l.target}`);
    const lid = `S${String(n).padStart(4, '0')}L${String(l.idx).padStart(2, '0')}`;
    if (oldK !== undefined && oldK !== l.known) { changed++; md += `| ${lid} (LEGO) | ${n} | ${l.target} | ${oldK} | **${lr.known_text}** | ${how(l.known)} | ${why(l.known)} |\n`; }
    for (const [kind, list] of [['B', l.build], ['U', l.use]]) for (const p of list) {
      const ok = old.get(`${n}|${l.idx}|${kind}|${p.target}`);
      const row = r.phraseRows.find((x) => x.target_text.replace(/[.?!]$/, '').trim().toLowerCase() === p.target.replace(/[.?!]$/, '').trim().toLowerCase() && x.lego_index === l.idx);
      if (ok !== undefined && ok !== p.known) { changed++; md += `| ${row ? row.id.replace('bre_for_fra:', '') : '(dropped as bare)'} | ${n} | ${p.target} | ${ok} | **${p.known}** | ${how(p.known)} | ${why(p.known)} |\n`; }
      else if (gendered(p.target) && how(p.known)) unchangedGendered.push(`| ${row ? row.id.replace('bre_for_fra:', '') : ''} | ${n} | ${p.target} | ${p.known} | ${how(p.known)} |`);
    }
  }
}
md += `\n${changed} rows changed.\n\n## Rows left as planned because the gender was already in the French\n\n| row id | seed | Breton | French (unchanged) | how the gender is shown |\n|---|---|---|---|---|\n${unchangedGendered.join('\n')}\n`;
md += fs.readFileSync(path.join(__dirname, 'table-notes.md'), 'utf8');
if (live) {
  md += `\n## Appendix: what each seed had live before (pre-rebuild rows, all replaced)\n\n`;
  for (const n of SEEDS) { const s = live.seeds.find((x) => x.seed_number === n); const ph = s.legos.flatMap((l) => l.basket_phrases || []); md += `- seed ${n}: ${s.legos.length} LEGOs, ${ph.length} phrases — ${s.legos.map((l) => `${l.lego_id} "${l.target_text}" = "${l.known_text}"`).join('; ')}\n`; }
}
fs.writeFileSync(path.join(__dirname, 'table.md'), md); console.log(`table.md: ${changed} changed rows, ${unchangedGendered.length} gendered rows unchanged`);
