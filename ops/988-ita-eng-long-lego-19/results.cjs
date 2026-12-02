#!/usr/bin/env node
'use strict';
// cs #988: build the results table (markdown) from applied/*.json + renders.jsonl. Reads files only.
const fs = require('fs'); const path = require('path');
const A = path.join(__dirname, 'applied');
const R = fs.readFileSync(path.join(A, 'renders.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const LISTEN = process.argv[2] || '(listening page)';
const items = ['S0209L03', 'S0115', 'S0091L02', 'S0614L01', 'S0343L02', 'S0454L02', 'S0605L01'];
const total = R.reduce((s, r) => s + (r.charsSpent || 0), 0);
let md = `# ita_for_eng — the 19 missed long LEGOs: APPLIED (cs #988)

Kai said YES at 13:56Z on 2 Dec to the cs #899 plan (d/409af9b9). All 7 items with an action are live. **${total.toLocaleString('en')} characters** of course-voice TTS. **0 silent slots** on readback, and **0 rows held**: every row read live matched the plan's 12:50Z baskets.

Listening page (UNHEARD): ${LISTEN}

**S0614L01 went TWO-way, not three.** Canon **K40** forbids a bare *live | vive*. English "live" does not mark the third-person singular that *vive* is. The word that selects it (*la tua famiglia*) would sit outside the LEGO, and growing the LEGO to include it is possible. So the planned split went in: *your family live | vive la tua famiglia* (new) + *where | dove* (reuses S0070L02). If Kai still wants *la tua famiglia* taught on its own, the K40-safe shape is an overlap: *your family | la tua famiglia* first, then *vive la tua famiglia*. That needs a new basket.

The 10 KEEP and 2 NONE LEGOs were left untouched. **Seed 451** already said *quello che* live (another job did it), so it needed nothing.

| Item | What was done | Event | Rows | Chars |
|---|---|---|---|---|
`;
for (const id of items) {
  const a = JSON.parse(fs.readFileSync(path.join(A, `${id}-applied.json`), 'utf8')); const log = a.log;
  const n = (re) => log.filter((l) => re.test(l)).length;
  const parts = [[n(/^\s+move/), 'moved'], [n(/^\s+new/), 'added'], [n(/reword/), 'reworded'], [n(/delete component/), 'component tiles deleted']].filter(([c]) => c).map(([c, w]) => `${c} ${w}`);
  const ch = R.filter((r) => r.id === id).reduce((s, r) => s + (r.charsSpent || 0), 0);
  md += `| ${id} | ${log[0].replace(/\|/g, '\\|')} | ${String(a.response.event_id).slice(0, 8)} | ${parts.join(', ')} | ${ch} |\n`;
}
md += `
The S0115L02 re-cut cleared its intro link. Its known text and its hand-authored intro did not change, so the old intro clip 0f21d909 was re-linked (event 0e7b1771).

## Choices made on top of the plan
- S0091L02 optional row: "it isn't enough" became **"it's not enough"**, which matches the course's English at seed 91 (S0091L02U05 says "it's not").
- S0209L03: the plan named the faults but not the new texts, so I wrote them:
  - B03 → *to learn by meeting as a group | imparare incontrandosi come gruppo*.
  - B04 → *to work by meeting as a group | lavorare incontrandosi come gruppo*.
  - U05 → *they want to continue learning by meeting as a group | vogliono continuare a imparare incontrandosi come gruppo*. The plan's doc suggested *incontrandoci*, but that would break the LEGO (K50), so the subject became "they" instead.
- S0343L03 *worried about | preoccupata per*: the feminine is kept in both voices, because it refers to "she". Its intro adds *as in — she's worried about the economy* to carry that context.
- Moved rows keep their own clips. One of them, S0343L02U03 → S0343L03, has a female take saying *sicura* for the speaker's "I'm sure". That form is correct for a female speaker, so the clip was linked unchanged, past the spoken-text check.

## Gaps
- **Voices were not read back clip by clip.** They rest on the render route: new renders use the course's cast voice, library hits link only clips in that voice, and where the only existing clip was in another voice (Azure, xAI), it was re-recorded in the course voice under Kai's approval.
- The S0115 speaker rows (*come se fossi pronto a…*: 3 rows + the LEGO) were spoken as *pronto* in both voices, which is the masculine default. If one of the voices is female, Kai may want *pronta* there.
- S0454L03 *they came round | sono venuti* and the later S0516L03 *they came | sono venuti* now give the same Italian answer to two different English prompts. As the plan said, both stay new.
- Everything here is UNHEARD.

Per-row ops, undo data and clip ids are in ops/988-ita-eng-long-lego-19/applied/ on Popty main.
`;
process.stdout.write(md);
