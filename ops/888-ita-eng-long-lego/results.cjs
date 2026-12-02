'use strict';
// cs #894: writes results.md (the per-LEGO table) from applied/*.json + applied/renders.jsonl. No DB, no network.
const fs = require('fs');
const path = require('path');
const H = __dirname;
const plan = require('../../tools/course-optimization/ita-eng-long-lego-splits-2026-12-01.data.cjs');
const R = fs.readFileSync(path.join(H, 'applied/renders.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const chars = {};
for (const x of R) chars[x.id] = (chars[x.id] || 0) + (x.charsSpent || 0);
const order = Object.keys(plan.legos).filter((k) => plan.legos[k].status === 'plan').sort();
const rows = []; let tm = 0, ta = 0, tc = 0;
for (const id of order) {
  const v = plan.legos[id];
  const files = fs.readdirSync(path.join(H, 'applied')).filter((f) => f.startsWith(id + '-applied') && f.endsWith('.json'));
  if (!files.length) {
    rows.push(`| ${id} | ${v.target} | **held** | changed live since the plan: #987·AN (Kai's "it was" ruling) made it "era una sorpresa perché", so the plan's *è stata* rows no longer fit. As a result S0421L01 does NOT become a repeat. Its clips were already recorded in run 1, before the hold (they are now in the library, unused) | 0 | 0 | ${chars[id] || 0} |`);
    tc += chars[id] || 0;
    continue;
  }
  let mv = 0, ad = 0; const ev = [];
  for (const f of files) {
    const d = JSON.parse(fs.readFileSync(path.join(H, 'applied', f), 'utf8'));
    for (const o of d.ops) if (o.op === 'phrase.insert') { if (o.row.metadata && o.row.metadata.moved_from) mv++; else ad++; }
    ev.push(String(d.response.event_id || '').slice(0, 8));
  }
  const h = v.halves.map((x) => (x.is_new ? '' : '(taught) ') + x.target).join(' + ');
  rows.push(`| ${id} | ${v.target} → ${h} | applied | events ${ev.join(', ')} | ${mv} | ${ad} | ${chars[id] || 0} |`);
  tm += mv; ta += ad; tc += chars[id] || 0;
}
const md = `# Italian for English: long-LEGO splits (cs #894): results

On 2 Dec (12:29Z) Kai said YES to the 20 splittable LEGOs in the cs #459 family-5 plan. **19 were applied and 1 is held.** Every slot in every touched seed reads back with audio (0 silent), and every row contains its whole LEGO (P17). Audio used **${tc.toLocaleString('en-GB')} characters** (cap 15,000), including ${chars.S0130L01 || 0} on S0130 clips that are recorded but unused. Every new clip is in the course cast voice, except for target clips that the library already held.

Listening page (UNHEARD, 152 Italian clips and intros): https://watson.saysomethingin.app/k/wEb3yrBeQMe9b5mm684QUz/d/922a5e23

"rows added" counts each new LEGO's bare-LEGO row plus the new practice sentences. The bare row costs 0 characters because it reuses the LEGO's own clips.

| LEGO | split | result | detail | rows moved | rows added | chars |
|---|---|---|---|---|---|---|
${rows.join('\n')}
| **total** | | **19 applied, 1 held** | | **${tm}** | **${ta}** | **${tc}** |

## Where this differs from the plan, and why
- **14 planned sentences were not written as planned.**
  - 11 were dropped:
    - one did not contain its LEGO (P17);
    - one had *felici* where the LEGO has *felice*;
    - one used the indicative after *nessuno che*;
    - the rest used English the learner has not been taught by that seed (he's, she's, told, really, been, spoke, practising, listen).
  - 3 had their English re-worded: "it isn't possible" became "it's not possible", because *isn't* is not taught until seed 127.
  - The full list with reasons is in Popty at ops/888-ita-eng-long-lego/decisions.cjs.
- **S0106L03's English follows Kai's need-to/have-to ruling.** #897·AN had already changed *dobbiamo solo* to "we just have to", so the halves and the new rows say "have to". The Italian is as planned.
- **Taught halves go after the seed's other LEGOs.** No existing LEGO is renumbered, so no learner's progress moves. In S0236 and S0293 the taught half is therefore listed after the new one.
- **When both halves are new, the old rows moved to the new second-half LEGO with their own clips.** So did any row of a later LEGO in the same seed that contains the second half (S0103: 2, S0485: 1, S0599: 1). Each new LEGO also gets a bare-LEGO row, as is normal in this course.
- **English clips are in the course voice.** For a short time S0073L02's "I've got more to" was linked to an Azure clip from ron_for_eng. Kai's room ruled against that, so the line was re-recorded in the course voice (16 characters) and re-linked. After that, any English line that already existed only in other voices was re-recorded under Kai's approval.
- **The "possible" intro (S0050L03)** already had an xAI take, and Popty refused to record it again until it was given Kai's approval. It is now in the course voice.

## Gaps
- **S0130L01 is held** (see the table). Splitting it now means re-deriving its new sentences with *era*, which is Kai's call.
- **S0106L01's intro slot was already silent before this job and is still silent.** This job did not touch L01.
- **O12, the course-wide English check:** every phrase that uses a new half's English was checked. Only two places use different Italian, and both are correct inflections:
  - "possible" → *possibili* (18 rows, plural agreement, S0325 onwards);
  - one female take of "I'm too busy" → *occupata*.
- **course_round_index:** I have no Popty route to refresh this view. Popty's own pipeline refreshes it when LEGOs change. The readbacks come from the live seeds route.
- **Audio pass:** queued (pending request c63b4205).
- **Phrase ids:** the tool set the labels itself, following Popty's B/U pattern, because phrase.insert requires an id.
- **Writer limit:** from the S0293 batch onwards, every batch waited until there were fewer than 3 other writers and the load gate was not red. The first four splits ran before that check existed, but they ran one at a time.
`;
fs.writeFileSync(path.join(H, 'results.md'), md);
console.log(tm, ta, tc);
